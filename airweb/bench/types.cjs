// Count the equivalent erasable TypeScript and check that it emits the same scripts.
const {stripTypeScriptTypes}=require('node:module')
const {writeFileSync}=require('node:fs')
const {join}=require('node:path')
const refs=require('./conventional.cjs')
const results=require('./suite.json').cases
const enc=require('js-tiktoken').getEncoding('o200k_base')
const rows={}
for(const [id,src] of Object.entries(refs)){
  const ts=src.replace(/<script>(.*?)<\/script>/,(_,js)=>{
    const typed=js.replaceAll('(_,i)=>','(_:unknown,i:number)=>').replace('let n=0','let n:number=0')
    const erased=stripTypeScriptTypes(typed).replace(/ +(?=[,)=])/g,'')
    if(erased!==js)throw Error('unequal output '+id)
    return '<script>'+typed+'</script>'
  })
  rows[id]={air:results[id].airTokens,web:enc.encode(src).length,ts:enc.encode(ts).length}
}
const totals=Object.fromEntries(['air','web','ts'].map(k=>[k,Object.values(rows).reduce((s,r)=>s+r[k],0)]))
console.table(rows)
console.log(totals)
writeFileSync(join(__dirname,'tokens.json'),JSON.stringify({rows,totals},null,2)+'\n')
