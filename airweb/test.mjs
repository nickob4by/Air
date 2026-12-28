import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {compile} from './airweb.mjs'

function run(source, options) {
  const html = compile(source,options)
  const marked = html.includes(" data-click>")
  const buttons = Array.from(html.matchAll(marked ? /<button[^>]* data-click>/g : /<button[ >]/g),()=>({}))
  const bindings = Array.from(html.matchAll(/<(?:span data-bind|output)>([0-9]+)/g),m=>({textContent:m[1]}))
  const document = {querySelectorAll: selector => ["button","[data-click]"].includes(selector) ? buttons : bindings}
  runInNewContext(html.split('<script>')[1].split('</script>')[0], {document,atob})
  return index => {
    buttons[index].onclick()
    return bindings.map(node => String(node.textContent))
  }
}
const click = run(readFileSync(new URL('score.airweb',import.meta.url),'utf8'))
assert.deepEqual(click(0),['1','0'])
assert.deepEqual(click(2),['1','1'])
assert.deepEqual(click(1),['0','1'])
assert.deepEqual(click(3),['0','0'])
const calc = run(`state n: i64 = 3
on sub: n = n - 5
on double: n = n * 2
view
button @sub {n}
button @double twice`)
assert.deepEqual(calc(0),['-2'])
assert.deepEqual(calc(1),['-4'])
assert.throws(()=>compile('view\np {missing}'),/line 2.*unknown binding/)
assert.throws(()=>compile('state x: i64 = true'),/literal/)
assert.throws(()=>compile('view\nbutton @oops Go'),/known action/)
assert.match(compile('view\np <hello>\nstyle\np | color red'),/&lt;hello&gt;/)
assert.ok(compile('view\np Hi\nstyle\np | color red').includes('p{color:red}'))
const wrap = `state x: i64 = 9223372036854775807
state y: i64 = 1
on add: x = x + y
view
p {x} {y} {x}
button @add Next
button @add Also next`
const inc = run(wrap)
assert.deepEqual(inc(1),['-9223372036854775808','1','-9223372036854775808'])
assert.deepEqual(inc(0),['-9223372036854775807','1','-9223372036854775807'])
assert.ok(!compile(wrap).includes('WebAssembly'))
if(process.argv.includes('--wasm')) assert.deepEqual(run(wrap,{wasm:true})(0),['-9223372036854775808','1','-9223372036854775808'])
const cross = `state a: i64 = 2
state b: i64 = 2
on left: a = a + 1
on right: b = a + 1
view
output {a}
button @left First
output {b}
button @right Second`
const linked = run(cross)
assert.deepEqual(linked(0),['3','2'])
assert.deepEqual(linked(1),['3','4'])
assert.ok(compile(cross+'\nstyle\nspan | color red').includes('<span data-bind>'))
assert.ok(compile(cross+'\nbutton Passive').includes(' data-click>'))
console.log('Air Web tests passed')
