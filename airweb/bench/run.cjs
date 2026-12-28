const fs = require('node:fs'), os = require('node:os'), z = require('node:zlib')
const {execFileSync:exec} = require('node:child_process')
const {stripTypeScriptTypes} = require('node:module')
const {chromium} = require('playwright-core')
const enc = require('js-tiktoken').getEncoding('o200k_base')
process.chdir(__dirname+'/..')
const tmp = fs.mkdtempSync(os.tmpdir()+'/airweb-bench-')
const read = path => fs.readFileSync(path,'utf8')
const timed = fn => {const start=performance.now(); fn(); return performance.now()-start}
const median = a => [...a].sort((a,b)=>a-b)[Math.floor(a.length/2)]
async function main(){
  const build = () => exec(process.execPath,['airweb.mjs','score.airweb',tmp+'/air.html'])
  build()
  const air = read(tmp+'/air.html')
  // Share the same CSS and page structure, dropping compiler-specific attributes.
  const prefix = read('bench/prefix.html')
  const js = `
const scores = [0, 0]
const displays = document.querySelectorAll('output')
document.querySelectorAll('button').forEach((button, i) => {
  const team = Math.floor(i / 2)
  button.onclick = () => {
    scores[team] = i % 2 ? 0 : scores[team] + 1
    displays[team].textContent = String(scores[team])
  }
})
`
  const ts = js.replace('scores =','scores: number[] =').replace('(button, i)','(button: HTMLButtonElement, i: number)')
  const wrap = code => prefix+'<script>'+code+'</script></body></html>'
  const pages = {air, js:wrap(js), ts:wrap(stripTypeScriptTypes(ts).replace(/ +(?=[=,)])/g,' '))}
  const sources = {air:read('score.airweb'),js:wrap(js),ts:wrap(ts)}
  const results = {}
  pages.both = wrap(js.replace("displays[team].textContent = String(scores[team])","displays.forEach((d,j) => d.textContent = String(scores[j]))"))
  sources.both = pages.both
  pages.text = wrap(js.replace("displays[team].textContent","displays[team].firstChild.data"))
  sources.text = pages.text
  const fast = 'let [a,b,c,d]=document.querySelectorAll("button"),[x,y]=document.querySelectorAll("output"),i=0,j=0;a.onclick=()=>x.textContent=++i;b.onclick=()=>x.textContent=i=0;c.onclick=()=>y.textContent=++j;d.onclick=()=>y.textContent=j=0'
  pages.fast = wrap(fast)
  sources.fast = pages.fast
  pages.cached = air.replace('of q("output")','of Array.from(q("output"),e=>e.firstChild)').replaceAll('.textContent=', '.data=')
  sources.cached = sources.air
  fs.writeFileSync(tmp+"/source.ts.html",sources.ts)
  const strip = () => exec(process.execPath,["bench/strip.cjs",tmp+"/source.ts.html",tmp+"/ts.html"])
  strip()
  if(read(tmp+"/ts.html")!==pages.ts) throw Error("TS output mismatch")
  for(const [key,page] of Object.entries(pages)){
    results[key]={sourceBytes:Buffer.byteLength(sources[key]),tokens:enc.encode(sources[key]).length,
      bytes:Buffer.byteLength(page),gzip:z.gzipSync(page,{level:9}).length,brotli:z.brotliCompressSync(page).length,clickMs:[]}
    fs.writeFileSync(tmp+'/'+key+'.html',page)
  }
  const browser = await chromium.launch({executablePath:'/usr/bin/google-chrome-stable',headless:true,chromiumSandbox:true})
  try {
    const page = await browser.newPage()
    page.on('pageerror',e=>console.error(e))
    const keys = Object.keys(pages)
    for(let round=0;round<15;round++){
      for(const key of keys){
        await page.goto('file://'+tmp+'/'+key+'.html')
        const ms = await page.evaluate(()=>{
          const b = document.querySelectorAll('button'), d = document.querySelectorAll('output')
          const check = (x,y)=>{if(d[0].textContent!==String(x)||d[1].textContent!==String(y)) throw Error('score mismatch')}
          check(0,0)
          b[0].click(); b[2].click(); b[0].click(); check(2,1)
          b[1].click(); check(0,1); b[3].click(); check(0,0)
          function play(n){for(let i=0;i<n;i++) b[(i%2)*2].click()}
          play(2000)
          const start=performance.now()
          play(10000)
          const elapsed=performance.now()-start
          check(6000,6000)
          return elapsed
        })
        results[key].clickMs.push(ms)
      }
      keys.push(keys.shift())
    }
    for(const row of Object.values(results)) row.medianClickMs=median(row.clickMs)
    const cliMs=[],tsMs=[]
    for(let i=0;i<15;i++){cliMs.push(timed(build));tsMs.push(timed(strip))}
    console.log(JSON.stringify({cpu:os.cpus()[0].model,node:process.version,chrome:browser.version(),results,cliMs,tsMs,medianTsMs:median(tsMs),medianCliMs:median(cliMs)},null,2))
  } finally {await browser.close()}
}
main().finally(()=>fs.rmSync(tmp,{recursive:true,force:true}))
