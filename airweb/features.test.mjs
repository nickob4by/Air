import assert from 'node:assert/strict'
import {readFileSync, mkdtempSync, writeFileSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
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

// 1. Real web tags + safe attributes
const media=compile(`main
  a.nav [href="#work" aria-label="Go to work"] Work
  picture
    source [src="hero.avif" type="image/avif"]
    img.hero [src="hero.jpg" alt="Studio" loading="lazy"]
  svg [viewBox="0 0 24 24" aria-label="Arrow"]
    path [d="M5 12h14" fill="none" stroke="currentColor" stroke-width="2"]
  video [src="reel.mp4" controls muted loop playsinline]`)
assert.ok(media.includes('<a class=nav href="#work" aria-label="Go to work">Work</a>'))
assert.ok(media.includes('<source src="hero.avif" type="image/avif">'))
assert.ok(media.includes('<img class=hero src="hero.jpg" alt="Studio" loading="lazy">'))
assert.ok(media.includes('<svg viewBox="0 0 24 24" aria-label="Arrow">'))
assert.ok(media.includes('<path d="M5 12h14" fill="none" stroke="currentColor" stroke-width="2"></path>'))
assert.ok(media.includes('<video src="reel.mp4" controls muted loop playsinline></video>'))
assert.throws(()=>compile('a [href="javascript:alert(1)"] bad'),/unsafe URL/)
assert.throws(()=>compile('div [onclick="alert(1)"] bad'),/unsupported attribute/)
assert.throws(()=>compile('img [src="a.png" alt="x"]\n  p bad'),/void element/)

// 2. First-class scroll choreography syntax
const scroll=compile(`section clip
  scroll-timeline --hero-tl
  div.card
    scroll zoom 0.46..1 on --hero-tl
    scroll parallax -60..60 on --hero-tl
    scroll glow #2e2e2e..#fff on --hero-tl
    scroll reveal 40px on --hero-tl
    h2 Hello`)
assert.ok(scroll.includes('view-timeline-name:--hero-tl'))
assert.ok(scroll.includes('overflow:clip'))
assert.ok(scroll.includes('@keyframes awScrollZoom'))
assert.ok(scroll.includes('@keyframes awScrollRange'))
assert.ok(scroll.includes('@keyframes awScrollGlow'))
assert.ok(scroll.includes('@keyframes awScrollReveal'))
assert.ok(scroll.includes('--awS0:0.46;--awS1:1'))
assert.ok(scroll.includes('--awY0:-60px;--awY1:60px'))
assert.ok(scroll.includes('--awC0:#2e2e2e;--awC1:#fff'))
assert.ok(scroll.includes('prefers-reduced-motion'))

// 3. Multi-file includes + scoped component styles
const dir=mkdtempSync(join(tmpdir(),'airweb-inc-'))
try{
  writeFileSync(join(dir,'badge.airweb'),`component Badge label\n  span.pill $label\n  style\n    .pill | background $accent | border-radius 99px\n`)
  writeFileSync(join(dir,'cycleA.airweb'),'include cycleB.airweb\n')
  writeFileSync(join(dir,'cycleB.airweb'),'include cycleA.airweb\n')
  const page=compile('token accent #2a9df4\ninclude badge.airweb\nmain\n  Badge Live\n  Badge Fast',{baseDir:dir})
  assert.ok(page.includes('class="pill awC_Badge"'))
  assert.equal((page.match(/background:#2a9df4/g)||[]).length,1)
  assert.ok(page.includes('Live')&&page.includes('Fast'))
  assert.throws(()=>compile('include cycleA.airweb',{baseDir:dir}),/circular include/)
  assert.throws(()=>compile('include missing.airweb',{baseDir:dir}),/missing include/)
}finally{rmSync(dir,{recursive:true,force:true})}

console.log('Compact syntax, scenes, diagnostics and batching passed')
