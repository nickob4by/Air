// Local, trusted sample only. Import and build do not run browser scripts.
const {chromium}=require('playwright-core')
const {execFileSync}=require('node:child_process')
const fs=require('node:fs')
const {join}=require('node:path')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const root=fs.mkdtempSync(join(require('node:os').tmpdir(),'airv-site-'))
async function check(){
  fs.mkdirSync(join(root,'public/news'),{recursive:true})
  fs.writeFileSync(join(root,'public/index.html'),'<link rel="stylesheet" href="style.css"><button>Record</button><output>0</output><a href="news/index.html">News</a><script src="app.js"></script>')
  fs.writeFileSync(join(root,'public/style.css'),'button{color:#125634}')
  fs.writeFileSync(join(root,'public/app.js'),'document.querySelector("button").onclick=()=>document.querySelector("output").textContent++')
  fs.writeFileSync(join(root,'public/news/index.html'),'<h1>News</h1><a href="../index.html">Home</a>')
  execFileSync(join(__dirname,'airv'),['site','public','-o','project'],{cwd:root})
  execFileSync(join(__dirname,'../../airweb/airweb'),['build','project','output'],{cwd:root})
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome-stable',chromiumSandbox:true})
  try{
    const page=await browser.newPage()
    page.setDefaultTimeout(4000)
    for(const base of ['public','output']){
      await page.goto(pathToFileURL(join(root,base,'index.html')).href)
      await page.locator('button').click({clickCount:2})
      assert.equal(await page.locator('output').innerText(),'2')
      assert.equal(await page.locator('button').evaluate(b=>getComputedStyle(b).color),'rgb(18, 86, 52)')
      await page.locator('a').click()
      assert.equal(await page.locator('h1').innerText(),'News')
      await page.locator('a').click()
      await page.locator('button').waitFor()
    }
    console.log('Original and rebuilt pages passed stylesheet, event and navigation tests')
  }finally{await browser.close()}
}
check().finally(()=>fs.rmSync(root,{recursive:true,force:true}))
