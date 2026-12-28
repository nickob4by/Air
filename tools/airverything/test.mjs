import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,rmSync,mkdirSync,readFileSync,writeFileSync,existsSync,symlinkSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {importDocument,compileDocument} from '../../airweb/document.mjs'
import {importSite} from '../../airweb/site.mjs'
import {wasm} from './lift.mjs'

const dir=mkdtempSync(join(tmpdir(),'airv-import-'))
const local=name=>join(dir,name)
const tool=name=>fileURLToPath(new URL(name,import.meta.url))
const run=(cmd,...args)=>execFileSync(cmd,args,{cwd:dir,encoding:'utf8',stdio:'pipe'})
const airv=(...args)=>run(tool('./airv'),...args)
const write=(p,data)=>writeFileSync(local(p),data)
const read=p=>readFileSync(local(p))
const instantiate=p=>new WebAssembly.Instance(new WebAssembly.Module(read(p))).exports.calc
try{
  write('math.c','unsigned long calc(unsigned long a,unsigned long b){return (a*3+b)^42;}\n')
  run('clang','-O2','-c','math.c','-o','math.o')
  run('clang','-O2','-c','-emit-llvm','math.c','-o','math.bc')
  run('clang','-shared','math.o','-o','math.so')
  write('main.c','int main(void){return 0;}')
  run('clang','main.c','math.o','-o','math.elf')
  write('original.air','A1Fiii:Bii:ki3;m0,2;a3,1;ki42;X4,5;R6')
  run('air_wasm','original.air','-o','math.wasm','--name','calc')
  const original=instantiate('math.wasm')
  for(const format of ['wasm','bc','o','so','elf']){
    const input='math.'+format
    const output=input+'.air'
    airv('lift',input,'--function','calc','--params','2','-o',output)
    run('air_wasm',output,'-o','new.wasm','--name','calc')
    const calc=instantiate('new.wasm')
    for(const a of [-9223372036854775808n,-11n,0n,1n,99n,9223372036854775807n])
      for(const b of [-8n,0n,29n]){
        const expected=BigInt.asIntN(64,(a*3n+b)^42n)
        assert.equal(original(a,b),expected)
        assert.equal(calc(a,b),expected)
      }
    assert.throws(()=>airv('lift',input,'--function','calc','--params','2','-o',output),/EEXIST/)
  }
  assert.throws(()=>wasm(read('math.wasm'),'alloc'),/unsupported/)
  run('clang','--target=wasm32','-nostdlib','-Wl,--no-entry','-Wl,--export=calc','-O2','math.c','-o','narrow.wasm')
  airv('lift','narrow.wasm','--function','calc','-o','narrow.air')
  run('air_wasm','narrow.air','-o','wide.wasm','--name','calc')
  const narrow=instantiate('narrow.wasm'),wide=instantiate('wide.wasm')
  for(const x of [-2147483648,-11,0,17,2147483647])assert.equal(wide(BigInt(x),7n),BigInt(narrow(x,7)))
  console.log('Wasm i32 arithmetic and signed extension passed')
  write('load.c','long load(long *a){return *a;}')
  run('clang','-c','-O2','load.c','-o','load.o')
  assert.throws(()=>airv('lift','load.o','--function','load','--params','1','-o','bad.air'),/unsupported/)
  assert.ok(!existsSync(local('bad.air')))
  console.log('Wasm, bitcode, ELF object, shared library and executable passed 90 arithmetic checks')
  const home='<!doctype html>\r\n<html><head><link rel="stylesheet" href="theme.css"></head><body><h1 class="hero big">Hello &amp; welcome</h1><a href="info/about.html">More</a><img src="pixel.png"><script src="app.js"></script></body></html>'
  const about='<h2>About</h2><a href="../index.html">Back</a><script>if(1 < 3) document.title="OK"</script>'
  const files={'index.html':home,'info/about.html':about,'theme.css':'.hero{color:teal}','app.js':'document.body.dataset.loaded=1','pixel.png':Buffer.from([137,80,78,71,0,254])}
  mkdirSync(local('web/info'),{recursive:true})
  for(const [p,data] of Object.entries(files))write('web/'+p,data)
  airv('site','web','-o','project')
  run(tool('../../airweb/airweb'),'build','project','out')
  for(const p in files)assert.deepEqual(read('web/'+p),read('out/'+p))
  const path='project/pages/index.html.airweb'
  const page=read(path).toString()
  assert.match(page,/h1\.hero\.big/)
  write(path,page.replace('Hello','Hi'))
  run(tool('../../airweb/airweb'),'build','project','edited')
  assert.equal(read('edited/index.html').toString(),home.replace('Hello','Hi'))
  assert.throws(()=>importSite(local('web'),local('web/output')),/outside/)
  symlinkSync(local('web/index.html'),local('web/linked'))
  assert.throws(()=>importSite(local('web'),local('failed')),/symlink/)
  assert.ok(!existsSync(local('failed')))
  for(const html of ['<ul><li>one<li>two</ul>','<textarea>\n<a>🍊</textarea>', '<!--a>b--><div title=">">ok</div>', '<svg><path d="M0 0"/></svg>', '<style>\na{color:red}\n</style>', '<p>1 < 2</p>', '<script>let x="</scriptable>"</script>']){
    assert.equal(compileDocument(importDocument(html)),html)
  }
  console.log('Site round trip, page edits, assets, path guards and markup edge cases passed')
}finally{rmSync(dir,{recursive:true,force:true})}
