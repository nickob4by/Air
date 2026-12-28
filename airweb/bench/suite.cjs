const fs=require('node:fs'),{join}=require('node:path'),{pathToFileURL}=require('node:url')
const {execFileSync}=require('node:child_process')
const {gzipSync}=require('node:zlib')
const {chromium}=require('playwright-core')
const enc=require('js-tiktoken').getEncoding('o200k_base')
const refs=require('./conventional.cjs')
const dir=fs.mkdtempSync(join(require('node:os').tmpdir(),'aw-suite-'))
const median=a=>[...a].sort((a,b)=>a-b)[Math.floor(a.length/2)]
const read=p=>fs.readFileSync(p,'utf8')
process.chdir(join(__dirname,'..'))
async function run(){
  const {compile}=await import('../airweb.mjs')
  const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome-stable',chromiumSandbox:true})
  try{
    const page=await browser.newPage({reducedMotion:'reduce'})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    const result={browser:browser.version(),cases:{}}
    for(const [name,ref] of Object.entries(refs)){
      const src=read('examples/'+name+'.airweb')
      const air=compile(src)
      const compileMs=Array.from({length:7},()=>{const t=performance.now();compile(src);return performance.now()-t})
      const scene=['product','particles'].includes(name)
      const baseline=scene?ref.replace(/<script>.*<\/script>/,()=>air.slice(air.indexOf('<script>'),air.lastIndexOf('</script>')+9)).replace('<canvas>','<canvas class="awScene0">'):ref
      const row={airTokens:enc.encode(src).length,webTokens:enc.encode(ref).length,compileMs,variants:{}}
      row.savings=Math.round(100*(1-row.airTokens/row.webTokens))
      const variants={air,web:baseline}
      if(name==='table'){
        variants.loops=compile(src,{compactLoops:true})
        row.loopCompileMs=Array.from({length:7},()=>{const t=performance.now();compile(src,{compactLoops:true});return performance.now()-t})
      }
      for(const [key,html] of Object.entries(variants)){
        fs.writeFileSync(join(dir,name+key+'.html'),html)
        row.variants[key]={bytes:Buffer.byteLength(html),gzip:gzipSync(html).length,loadMs:[]}
      }
      for(let round=0;round<4;round++){
        const views=[]
        for(const key of round%2?Object.keys(variants):Object.keys(variants).reverse()){
          const width=round%2?375:1280
          await page.setViewportSize({width,height:800})
          await page.goto(pathToFileURL(join(dir,name+key+'.html')).href)
          if(scene)await page.waitForSelector('canvas[data-backend]',{timeout:10000})
          const state=await page.evaluate(name=>{
            if(name==='dashboard'||name==='store')document.querySelector('button').click()
            if(name==='form'){
              const input=document.querySelector('input')
              if(input.validity.valid)throw Error('required')
              input.value='a@example.com'
              if(!input.validity.valid)throw Error('email')
            }
            if(name==='table'){
              const rows=document.querySelectorAll('tr')
              if(rows.length!==10000||Array.from(rows).some((r,i)=>r.cells[0].textContent!=='Item '+(i+1)||r.cells[1].textContent!=='In stock')) throw Error('table mismatch')
            }
            const last=document.querySelector('main,table,form,canvas,body>div')||document.body
            const rect=last.getBoundingClientRect()
            if(document.documentElement.scrollWidth>innerWidth)throw Error('overflow '+name)
            const load=performance.getEntriesByType('navigation')[0].loadEventEnd
            return {text:name==="table"?"validated":document.body.innerText,geometry:[rect.width,rect.height],backend:document.querySelector('canvas')?.dataset.backend,load}
          },name)
          row.variants[key].loadMs.push(state.load)
          if(scene)row.variants[key].backend=state.backend
          delete state.load
          views.push(state)
        }
        if(views.some(v=>JSON.stringify(v)!==JSON.stringify(views[0]))||errors.length)throw Error(name+' mismatch '+JSON.stringify(views.map(v=>[v.text.slice(0,100),v.geometry]))+errors)
      }
      result.cases[name]=row
      console.log(name,row.savings+'%',median(compileMs).toFixed(2)+'ms',row.variants.air.bytes,row.variants.web.bytes)
    }
    const native='native/airweb-static'
    if(fs.existsSync(native)){
      const input='examples/static.airweb'
      const expected=compile(read(input))
      result.nativeMs=Array.from({length:21},()=>{
        const t=performance.now()
        const html=execFileSync('./'+native,[input],{encoding:'utf8'})
        fs.writeFileSync(join(dir,'static.html'),html)
        const dt=performance.now()-t
        if(html!==expected)throw Error('native parity')
        return dt
      })
      console.log('native median',median(result.nativeMs))
    }
    fs.writeFileSync('bench/suite.json',JSON.stringify(result,null,2)+'\n')
  }finally{await browser.close()}
}
run().finally(()=>fs.rmSync(dir,{recursive:true,force:true}))
