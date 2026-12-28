import {readFileSync,writeFileSync,mkdtempSync,rmSync,statSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'

const fail=msg=>{throw Error(msg)}
const binary={add:'a',sub:'s',mul:'m',and:'A',or:'O',xor:'X'}
class Kernel{
  constructor(params){
    if(!Number.isInteger(params)||params<0||params>64)fail('invalid parameter count')
    this.n=this.params=params
    this.ops=[]
  }
  emit(op){
    if(this.n>=4096)fail('function too large')
    this.ops.push(op)
    return this.n++
  }
  literal(value){return this.emit('ki'+BigInt.asIntN(64,BigInt(value)))}
  op(name,a,b){
    if(!Object.hasOwn(binary,name))fail('unsupported operation '+name)
    return this.emit(binary[name]+a+','+b)
  }
  finish(result){
    if(!Number.isInteger(result)||result<0||result>=this.n)fail('missing return value')
    const args='i'.repeat(this.params)
    return 'A1Fi'+args+':B'+args+':'+[...this.ops,'R'+result].join(';')
  }
}

// Read only validated sections. Never instantiate the supplied module.
class Reader{
  constructor(bytes){this.bytes=bytes;this.pos=0}
  get more(){return this.pos<this.bytes.length}
  byte(){if(!this.more)fail('unexpected end of Wasm');return this.bytes[this.pos++]}
  leb(signed=false){
    let v=0n
    for(let shift=0n;shift<70n;shift+=7n){
      const b=this.byte()
      v|=BigInt(b&127)<<shift
      if(!(b&128))return signed?((b&64)?v-(128n<<shift):v):Number(v)
    }
    fail('invalid LEB128')
  }
  chunk(){
    const n=this.leb(),start=this.pos
    this.pos+=n
    if(this.pos>this.bytes.length)fail('truncated section')
    return new Reader(this.bytes.subarray(start,this.pos))
  }
  vector(fn){
    const count=this.leb()
    if(count>100000)fail('section too large')
    return Array.from({length:count},fn)
  }
}
export function wasm(bytes,name){
  if(!WebAssembly.validate(bytes))fail('invalid Wasm module')
  const reader=new Reader(bytes),sections=new Map()
  reader.pos=8
  while(reader.more){
    const id=reader.byte(),section=reader.chunk()
    sections.set(id,section)
  }
  if(sections.get(2)?.leb())fail('imported modules are unsupported')
  const types=sections.get(1),functions=sections.get(3),exports=sections.get(7),code=sections.get(10)
  if(!types||!functions||!exports||!code)fail('expected an exported function')
  const signatures=types.vector(()=>{
    if(types.byte()!==96)fail('unsupported Wasm type')
    return [types.vector(()=>types.byte()),types.vector(()=>types.byte())]
  })
  const indices=functions.vector(()=>functions.leb())
  const names=exports.vector(()=>[exports.chunk().bytes.toString(),exports.byte(),exports.leb()])
  const entry=names.find(([n,k])=>k===0&&n===name)
  if(!entry)fail('select --function from '+names.filter(x=>!x[1]).map(x=>x[0]).join(', '))
  const [args,out]=signatures[indices[entry[2]]]
  const width=out[0]
  if(![126,127].includes(width)||out.length!==1||args.some(t=>t!==width))fail('expected uniform i32 or i64 parameters and result')
  const narrow=width===127
  const f=new Kernel(args.length)
  const body=code.vector(()=>code.chunk())[entry[2]]
  const locals=args.map((_,i)=>i),stack=[]
  body.vector(()=>{
    const count=body.leb(),type=body.byte()
    if(count+locals.length>10000)fail('too many locals')
    for(let j=0;j<count;j++)locals.push(type===width?null:false)
  })
  const pop=()=>stack.pop()??fail('empty stack')
  const ops=narrow?{106:'add',107:'sub',108:'mul',113:'and',114:'or',115:'xor'}:{124:'add',125:'sub',126:'mul',131:'and',132:'or',133:'xor'}
  while(body.more){
    const op=body.byte()
    if(op===11||op===15){
      let result=pop()
      // Low 32 bits commute with all supported operations. Return signed i32 in Air's i64 ABI.
      if(narrow){
        const bits=f.literal(32)
        const left=f.emit('S'+result+','+bits)
        result=f.emit('H'+left+','+bits)
      }
      return f.finish(result)
    }
    if(op===1)continue
    if(op===(narrow?65:66))stack.push(f.literal(body.leb(true)))
    else if(op>=32&&op<=34){
      const i=body.leb()
      if(locals[i]===false)fail('mixed-width local')
      if(op!==32)locals[i]=pop()
      if(op!==33)stack.push(locals[i]??=f.literal(0))
    }else if(op===26)pop()
    else if(ops[op]){
      const b=pop(),a=pop()
      stack.push(f.op(ops[op],a,b))
    }else fail('unsupported Wasm opcode 0x'+op.toString(16))
  }
  fail('missing return')
}

const run=(tool,args)=>execFileSync(tool,args,{encoding:'utf8',timeout:10000,maxBuffer:8<<20})
function bitcode(input,name){
  const ir=run('llvm-dis',['-o','-',input])
  const func=ir.split(/^define /m).slice(1).find(s=>s.split('\n')[0].includes('@'+name+'('))
  if(!func)fail('missing LLVM definition '+name)
  const [header,...lines]=func.split(/^}/m)[0].trim().split('\n')
  const signature=/\bi64 @[^ (]+\(([^()]*)\)/.exec(header)
  if(!signature)fail('expected LLVM i64 signature')
  const args=signature[1]?signature[1].split(',').map(p=>{
    const arg=/^\s*i64\s+(?:\w+\s+)*(%[\w.]+)$/.exec(p)
    if(!arg)fail('expected i64 parameters')
    return arg[1]
  }):[]
  const f=new Kernel(args.length),regs=new Map(args.map((r,i)=>[r,i]))
  const val=s=>regs.get(s)??(/^-?\d+$/.test(s)?f.literal(s):fail('unknown operand '+s))
  for(const raw of lines){
    const s=raw.split(';')[0].trim()
    if(!s||/^[\w.]+:$/.test(s))continue
    if(/^ret i64 [-%\w.]+$/.test(s))return f.finish(val(s.slice(8)))
    const m=/^(%[\w.]+) = (\w+) (?:(?:nsw|nuw) )*i64 ([-%\w.]+), ([-%\w.]+)$/.exec(s)
    if(!m)fail('unsupported LLVM instruction '+s)
    regs.set(m[1],f.op(m[2],val(m[3]),val(m[4])))
  }
  fail('missing return')
}

// Only named, straight-line SysV integer leaf functions. No memory accesses.
function elf(input,name,params){
  if(!/^[0-6]$/.test(params))fail('ELF requires --params 0 through 6 for i64 arguments')
  const asm=run('llvm-objdump',['-r','--no-show-raw-insn','--x86-asm-syntax=intel','--disassemble-symbols='+name,input])
  if(!asm.includes('file format elf64-x86-64'))fail('expected x86-64 ELF')
  const lines=asm.split('<'+name+'>:')[1]?.split('\n')
  if(!lines)fail('no named function '+name)
  if(lines.some(line=>line.includes('R_X86_64_')))fail('relocations are unsupported')
  const f=new Kernel(+params)
  const regs=new Map(['rdi','rsi','rdx','rcx','r8','r9'].slice(0,+params).map((r,i)=>[r,i]))
  const val=s=>{
    if(regs.has(s))return regs.get(s)
    if(/^-?(?:0x[\da-f]+|\d+)$/.test(s))return f.literal(s[0]==='-'?-BigInt(s.slice(1)):BigInt(s))
    fail('unsupported or undefined operand '+s)
  }
  for(const raw of lines){
    if(!raw.trim())continue
    const line=raw.trim().replace(/^[\da-f]+:\s*/,'').replace(/\s+/g,' ')
    if(line==='ret')return f.finish(val('rax'))
    if(line==='endbr64'||line==='nop')continue
    const immediate=/^mov eax, (0x[\da-f]+|\d+)$/.exec(line)
    if(immediate){regs.set('rax',f.literal(BigInt.asUintN(32,BigInt(immediate[1]))));continue}
    if(line==='xor eax, eax'){regs.set('rax',f.literal(0));continue}
    const [,op,dst,src]=/^(\w+) (r(?:ax|cx|dx|di|si|8|9|10|11))(?:, (.+))?$/.exec(line)||[]
    if(!dst)fail('unsupported instruction '+line)
    let id
    if(op==='mov'||op==='movabs')id=val(src)
    else if(op==='lea'){
      const match=/^\[([\w]+)(?: \+ (?:([1248])\*)?(r\w+))?(?: ([-+]) (0x[\da-f]+|\d+))?\]$/.exec(src)
      if(!match)fail('unsupported address expression')
      id=val(match[1])
      if(match[3])id=f.op('add',id,f.op('mul',val(match[2]||'1'),val(match[3])))
      if(match[5])id=f.op(match[4]==='-'?'sub':'add',id,val(match[5]))
    }else if(op==='imul'&&src.includes(', ')){
      const [a,b]=src.split(', ')
      id=f.op('mul',val(a),val(b))
    }else if(op==='neg')id=f.op('sub',f.literal(0),val(dst))
    else if(op==='inc'||op==='dec')id=f.op(op==='inc'?'add':'sub',val(dst),f.literal(1))
    else if(op==='xor'&&src===dst)id=f.literal(0)
    else id=f.op(op==='imul'?'mul':op,val(dst),val(src))
    regs.set(dst,id)
  }
  fail('missing return')
}

export function liftFile(path,out,name,params){
  const input=resolve(path)
  if(statSync(input).size>32*1024*1024)fail('input exceeds 32 MiB')
  const bytes=readFileSync(input),magic=bytes.subarray(0,4).toString('hex')
  if(magic!=='0061736d'&&!/^[a-zA-Z_][\w.]*$/.test(name||''))fail('supply --function SYMBOL')
  const source=magic==='0061736d'?wasm(bytes,name):
    magic==='4243c0de'?bitcode(input,name):
    magic==='7f454c46'?elf(input,name,params):fail('expected WebAssembly, LLVM bitcode or x86-64 ELF')
  const dir=mkdtempSync(join(tmpdir(),'airv-lift-'))
  try{
    const tmp=join(dir,'function.air')
    writeFileSync(tmp,source)
    run('air',['check',tmp])
    writeFileSync(out,source,{flag:'wx'})
  }finally{rmSync(dir,{recursive:true,force:true})}
  return name+' → '+out+' (air check passed)'
}
