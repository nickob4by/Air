const {chromium}=require('playwright-core')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')
;(async()=>{
  const b=await chromium.launch({executablePath:'/usr/bin/google-chrome-stable',chromiumSandbox:true,args:['--enable-unsafe-webgpu','--use-angle=swiftshader']})
  try{
    const p=await b.newPage()
    p.on('console',m=>console.log(m.text()))
    p.on('pageerror',e=>console.error(e.message))
    await p.goto(pathToFileURL(join(__dirname,'../examples/particles.html')).href)
    await p.waitForSelector('canvas[data-backend]',{timeout:10000})
    const info=await p.evaluate(async()=>[!!navigator.gpu,!!await navigator.gpu?.requestAdapter(),document.querySelector('canvas').dataset.backend])
    console.log(info)
    if(info[2]!=="webgpu")throw Error("WebGPU fallback observed")
  }finally{await b.close()}
})()
