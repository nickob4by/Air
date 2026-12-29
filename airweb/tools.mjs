import {buildSite} from './site.mjs'
import {createRequire} from 'node:module'
import {statSync,readFileSync,writeFileSync,mkdtempSync,rmSync,realpathSync,existsSync} from 'node:fs'
import {tmpdir,homedir} from 'node:os'
import {resolve, dirname} from 'node:path'
import {pathToFileURL} from 'node:url'
import {compile} from './airweb.mjs'

export function warnings(source,html){
  const out=[]
  if(/<button[^>]*>\s*<\/button>/.test(html))out.push('W031 empty button')
  if(/(?:transition|transition-property):\s*(?:all|width|height|margin|left|top)/.test(html))out.push('W051 layout-changing transition')
  if(/animation\s*:/.test(html)&&!html.includes('prefers-reduced-motion'))out.push('W071 missing reduced motion')
  for(const [,id] of source.matchAll(/^on (\w+):/gm))if(!new RegExp('@'+id+'\\b').test(source))out.push('W072 unused action '+id)
  const classes=new Set()
  for(const [,value] of html.matchAll(/ class=("[^"]*"|[\w-]+)/g))for(const id of value.replaceAll('"','').split(' '))classes.add(id)
  const styles=html.match(/<style>([\s\S]*?)<\/style>/)?.[1]||''
  for(const [,id] of styles.matchAll(/(?:^|[}\n])\s*\.([a-zA-Z_][\w-]*)\s*\{/g))if(!classes.has(id))out.push('W073 unused class .'+id)
  return out
}

export async function verify(html){
  const require=createRequire(import.meta.url)
  const {chromium}=require(require.resolve('playwright-core',{paths:[new URL('.',import.meta.url).pathname,resolve(homedir(),'browser-comparison')]}))
  const dir=mkdtempSync(tmpdir()+'/airweb-check-')
  let browser
  try{
    const path=dir+'/check.html'
    writeFileSync(path,html)
    browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome-stable',chromiumSandbox:true})
    const page=await browser.newPage()
    const issues=new Set()
    page.on('pageerror',e=>issues.add(e.message))
    page.on('console',msg=>{if(msg.type()==='error')issues.add(msg.text())})
    await page.route(/^https?:/,r=>r.abort())
    const report=[]
    for(const width of [375,768,1440]){
      await page.setViewportSize({width,height:840})
      await page.emulateMedia({reducedMotion:width===375?'reduce':'no-preference'})
      await page.goto(pathToFileURL(path).href)
      await page.waitForFunction(()=>[...document.querySelectorAll('canvas')].every(c=>c.dataset.backend),null,{timeout:15000})
      const row=await page.evaluate(()=>{
        const errors=[]
        for(const input of document.querySelectorAll('input'))if(![...input.labels].some(l=>l.innerText.trim()))errors.push('W033 missing label '+input.name)
        if(document.documentElement.scrollWidth>innerWidth)errors.push('W042 horizontal overflow')
        for(const btn of document.querySelectorAll('button'))if(!btn.innerText.trim())errors.push('W031 empty button')
        if(matchMedia('(prefers-reduced-motion:reduce)').matches&&document.getAnimations().length)errors.push('W071 motion under reduced motion')
        function luminance(rgb){
          const v=rgb.map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
          return .2126*v[0]+.7152*v[1]+.0722*v[2]
        }
        const rgb=s=>s.startsWith('rgb(')?s.match(/\d+/g).map(Number):null
        for(const el of document.querySelectorAll('body *:not(script,canvas,style)')){
          if(![...el.childNodes].some(n=>n.nodeType===3&&n.data.trim()))continue
          const style=getComputedStyle(el)
          const ink=rgb(style.color)
          let bg
          for(let p=el;p;p=p.parentElement){
            const st=getComputedStyle(p)
            if(st.backgroundImage!=='none'||(st.backgroundColor.startsWith('rgba')&&!st.backgroundColor.endsWith(', 0)'))){bg=false;break}
            bg=rgb(st.backgroundColor)
            if(bg)break
          }
          if(!ink||bg===false)continue
          const a=luminance(ink),b=luminance(bg||[255,255,255])
          const ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05)
          const size=parseFloat(style.fontSize)
          if(ratio<(size>=24||(size>=18.66&&+style.fontWeight>=700)?3:4.5))errors.push('W032 low contrast '+el.innerText.slice(0,32))
        }
        return {width:innerWidth,backends:[...document.querySelectorAll('canvas')].map(c=>c.dataset.backend),errors}
      })
      for(const error of row.errors)issues.add(width+'px '+error)
      report.push(row)
    }
    return {report,issues:[...issues]}
  }finally{await browser?.close();rmSync(dir,{recursive:true,force:true})}
}

export async function cli(args){
  const [cmd,file,out]=args.filter(x=>!x.startsWith('--'))
  if(!file||!['build','check','optimize','bench','verify'].includes(cmd))throw Error('airweb check|verify|bench input  or  airweb build|optimize input output [--wasm]')
  if(args.some(v=>v.startsWith('--')&&!['--batch','--loops','--wasm'].includes(v)))throw Error('unknown build flag')
  if(cmd==="build"&&statSync(file).isDirectory()){
    if(args.some(v=>v.startsWith("--")))throw Error("site builds do not use single-page flags")
    console.log(buildSite(file,out));return
  }
  const source=readFileSync(file,'utf8')
  const baseDir=dirname(resolve(file))
  const build=()=>compile(source,{wasm:args.includes('--wasm'),compactLoops:args.includes('--loops'),batch:args.includes('--batch'),baseDir})
  const html=build()
  const issues=warnings(source,html)
  for(const w of issues)console.warn(w)
  if(cmd==='check')console.log('Compiled',Buffer.byteLength(html),'bytes')
  if(cmd==='build'||cmd==='optimize'){
    if(!out||resolve(file)===resolve(out)||(existsSync(out)&&realpathSync(file)===realpathSync(out)))throw Error('provide a different output path')
    writeFileSync(out,cmd==='optimize'?html.replace('<style></style>','').replace(/<\/body><\/html>$/,''):html)
  }
  if(cmd==='bench'){
    const times=Array.from({length:21},()=>{const t=performance.now();build();return performance.now()-t}).sort((a,b)=>a-b)
    console.log({warmCompileMedianMs:times[10],warmP95Ms:times[19],bytes:Buffer.byteLength(html)})
  }
  if(cmd==='verify'){
    const result=await verify(html)
    console.log(JSON.stringify(result))
    if(result.issues.length||issues.length)process.exitCode=1
  }
}
