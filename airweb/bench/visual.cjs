const {chromium}=require('playwright-core')
const {stripTypeScriptTypes}=require('node:module')
const fs=require('node:fs')
const {join}=require('node:path')
const {pathToFileURL}=require('node:url')
const tmp=fs.mkdtempSync(join(require('node:os').tmpdir(),'air-visual-'))
const cases={dashboard:96,motion:48,cubes:24}
const engines=['air','js','ts']
function fixture(compile,kind,count){
  const dashboard=kind==='dashboard', cube=kind==='cubes'
  const css=`body{margin:24px;background:#101426;color:white;font:16px system-ui}
button{padding:10px 20px;margin-bottom:16px}
main{display:grid;grid-template-columns:repeat(${dashboard?12:cube?6:8},1fr);gap:10px}
section{height:${dashboard?68:cube?145:96}px;display:grid;place-items:center;background:#212944;border-radius:10px;perspective:450px}
output{font:600 22px monospace}
.tile{width:52px;height:52px;background:linear-gradient(45deg,#23dbc6,#986eff);border-radius:12px;animation:wave 1.6s ease-in-out infinite alternate}
@keyframes wave{from{transform:translateX(-22px) rotate(-25deg);opacity:.45}to{transform:translateX(22px) rotate(115deg);opacity:1}}
.cube{position:relative;width:56px;height:56px;transform-style:preserve-3d;animation:spin 4s linear infinite}
@keyframes spin{from{transform:rotateX(25deg) rotateY(0deg)}to{transform:rotateX(385deg) rotateY(720deg)}}
.cube div{position:absolute;inset:0;backface-visibility:hidden;background:linear-gradient(135deg,#72eace,#3976c8);box-shadow:inset 0 0 0 1px #fff8}
${['Y(0','Y(90','Y(180','Y(270','X(90','X(-90'].map((r,i)=>'.cube div:nth-child('+(i+1)+'){transform:rotate'+r+'deg) translateZ(28px)}').join('\n')}
${[1,2,3,4].map(i=>'section:nth-child(4n+'+i+')>div{animation-delay:-'+i*0.3+'s}').join('\n')}`
  const repeat=s=>s.repeat(count)
  const air=`state n: i64 = 0
on tick: n = n + 1
view
button @tick Update
${dashboard?'':'output {n}\n'}main
${repeat('  section\n'+(dashboard?'    output {n}\n':cube?'    div.cube\n'+'      div\n'.repeat(6):'    div.tile\n'))}style
${css}`
  const out='<output>0</output>'
  const card=dashboard?out:cube?'<div class="cube">'+'<div></div>'.repeat(6)+'</div>':'<div class="tile"></div>'
  const base='<!doctype html><style>'+css+'</style><button>Update</button>'+(dashboard?'':out)+'<main>'+repeat('<section>'+card+'</section>')+'</main>'
  const js='let n=0;const nodes=[...document.querySelectorAll("output")];document.querySelector("button").onclick=()=>{const value=String(++n);for(const node of nodes)node.textContent=value}'
  const ts=stripTypeScriptTypes(js.replace('n=0','n:number=0').replace('value=','value:string='))
  const wrap=s=>base+'<script>'+s+'</script>'
  return {air:compile(air),js:wrap(js),ts:wrap(ts)}
}
async function measure({kind,count}){
  const cards=document.querySelectorAll('section'),anim=document.getAnimations()
  const outputs=[...document.querySelectorAll('output')],button=document.querySelector('button')
  if(cards.length!==count||anim.length!==(kind==='dashboard'?0:count)||outputs.length!==(kind==='dashboard'?count:1)||document.body.scrollWidth>innerWidth||document.body.scrollHeight>innerHeight) throw Error('layout mismatch '+kind)
  if(kind==='cubes'&&document.querySelectorAll('.cube div').length!==144) throw Error('missing faces')
  const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
  const work=[],intervals=[]
  let last=await frame()
  for(let i=0;i<110;i++){
    const start=performance.now()
    button.click()
    cards[count-1].getBoundingClientRect()
    const elapsed=performance.now()-start
    const now=await frame()
    if(i>=20){work.push(elapsed);intervals.push(now-last)}
    last=now
  }
  if(outputs.some(o=>o.textContent!=='110')||anim.some(a=>!(a.currentTime>0))) throw Error('update failed')
  return {work,intervals}
}
const percentile=(values,p)=>[...values].sort((a,b)=>a-b)[Math.ceil(values.length*p)-1]
async function run(){
  const {compile}=await import('../airweb.mjs')
  const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome-stable',headless:true,chromiumSandbox:true})
  try{
    const cdp=await browser.newBrowserCDPSession()
    const {gpu}=await cdp.send('SystemInfo.getInfo')
    const page=await browser.newPage({viewport:{width:1280,height:800}})
    const results={chrome:browser.version(),renderer:gpu.auxAttributes.glRenderer,compositing:gpu.featureStatus.gpu_compositing,summary:{},runs:{}}
    for(const [kind,count] of Object.entries(cases)){
      for(const [engine,html] of Object.entries(fixture(compile,kind,count))){
        fs.writeFileSync(join(tmp,kind+engine+'.html'),html)
        results.runs[kind+engine]=[]
      }
    }
    for(let r=0;r<3;r++){
      for(const [kind,count] of Object.entries(cases)){
        for(const engine of engines){
          const id=kind+engine
          await page.goto(pathToFileURL(join(tmp,id+'.html')).href)
          results.runs[id].push(await page.evaluate(measure,{kind,count}))
        }
      }
      engines.push(engines.shift())
    }
    for(const [id,runs] of Object.entries(results.runs)){
      const frames=runs.flatMap(r=>r.intervals),work=runs.flatMap(r=>r.work)
      results.summary[id]={hz:1000*frames.length/frames.reduce((a,b)=>a+b),p95FrameMs:percentile(frames,.95),over25ms:frames.filter(v=>v>25).length,medianWorkMs:percentile(work,.5),p95WorkMs:percentile(work,.95)}
    }
    fs.writeFileSync(join(__dirname,'visual.json'),JSON.stringify(results))
    console.log(results.renderer,results.compositing)
    console.table(results.summary)
  }finally{await browser.close()}
}
run().finally(()=>fs.rmSync(tmp,{recursive:true,force:true}))
