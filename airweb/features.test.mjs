import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {compile} from './airweb.mjs'
import {warnings} from './tools.mjs'
const file=name=>readFileSync(new URL('examples/'+name+'.airweb',import.meta.url),'utf8')
for(const name of ['static','landing','motion','form','portfolio','mobile','table']){
  assert.ok(!compile(file(name)).includes('<script>'),name)
}
const portfolio=compile(file('portfolio'))
assert.equal(portfolio.match(/<section/g).length,12)
assert.ok(portfolio.includes('Work 12'))
assert.equal(portfolio.match(/background:#e3edff/g).length,1)
assert.match(portfolio,/max-width:600px/)
assert.match(compile(file('motion')),/prefers-reduced-motion/)
assert.ok(compile(file('table'),{compactLoops:true}).length<1000)
assert.throws(()=>compile('@broken\np ok'),/invalid state/)
assert.throws(()=>compile('component A\n  A\nA'),/recursive/)
assert.throws(()=>compile('component A arg\n  h1 $arg\nA'),/arguments/)
assert.throws(()=>compile('repeat 1000000\n  p hello'),/repeat/)
assert.throws(()=>compile('scene x\n  cube 50000'),/count/)
assert.throws(()=>compile('scene x\n  particles 123\n  color </script>'),/directive/)
assert.throws(()=>compile('p $undefined'),/unknown parameter/)
assert.throws(()=>compile('input text name\n  p bad'),/cannot contain/)
assert.throws(()=>compile('input radio x'),/input type/)
assert.match(compile('p <b>'),/&lt;b&gt;/)
assert.match(compile('@a=0\nout {a}\nbtn Add -> a=9*3'),/=27n/)
assert.ok(!compile('state n: i64 = 0\non unused: n = n + 1\nview\np Hi',{wasm:true}).includes('script'))
assert.ok(warnings('',compile('btn')).some(w=>w.includes('empty')))
const html=compile(file('dashboard'),{batch:true})
let writes=0
const cells=Array.from({length:96},()=>({set textContent(v){writes++;assert.equal(v,'5')}}))
const button={}
runInNewContext(html.split('<script>')[1].split('</script>')[0],{queueMicrotask,document:{querySelectorAll:s=>s==='button'?[button]:cells}})
for(let i=0;i<5;i++)button.onclick()
assert.equal(writes,0)
await Promise.resolve()
assert.equal(writes,96)
assert.throws(()=>compile('component A x x\n  p $x\nA a b'),/parameters/)
assert.throws(()=>compile('@n=2\n  out {n}'),/children/)
assert.ok(warnings('',compile('p Hi\nstyle\n.unknown{color:red}')).some(w=>w.includes('unused class')))
console.log('Compact syntax, scenes, diagnostics and batching passed')
