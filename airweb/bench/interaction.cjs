const {chromium}=require('playwright-core')
const {pathToFileURL}=require('node:url')
const {join}=require('node:path')
const assert=require('node:assert/strict')
;(async()=>{
  const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome-stable',chromiumSandbox:true})
  try{
    const page=await browser.newPage()
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto(pathToFileURL(join(__dirname,'../examples/studio.html')).href)
    await page.waitForSelector('canvas[data-backend]')
    for(const [width,columns,reducedMotion] of [[375,1,'reduce'],[768,2,'no-preference'],[1440,3,'no-preference']]){
      await page.setViewportSize({width,height:840})
      await page.emulateMedia({reducedMotion})
      const actual=await page.evaluate(()=>{
        const [add,reset]=document.querySelectorAll('button')
        const value=()=>document.querySelector('section:last-child h2').textContent
        add.click()
        const pulse=add.getAnimations().length>0
        add.click()
        const score=value()
        reset.click()
        return [getComputedStyle(document.querySelector('main>div')).gridTemplateColumns.split(' ').length,pulse,score,value()]
      })
      assert.deepEqual(actual,[columns,width!==375,'2','0'])
      console.log(width,'passed')
    }
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
})()
