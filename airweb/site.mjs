import {copyFileSync,lstatSync,mkdirSync,readFileSync,readdirSync,realpathSync,rmSync,writeFileSync} from 'node:fs'
import {dirname,join,resolve,sep} from 'node:path'
import {importDocument} from './document.mjs'
import {compile} from './airweb.mjs'

const isPage=p=>/\.html?$/i.test(p)
const excluded=p=>p.startsWith('.')||['node_modules','__pycache__'].includes(p)||/\.(pem|key|p12|pfx|env|sqlite|sql|bak)$/i.test(p)
function walk(root,visit,prefix=''){
  for(const entry of readdirSync(join(root,prefix),{withFileTypes:true})){
    const p=join(prefix,entry.name)
    if(excluded(entry.name))throw Error('private or development file in export: '+p+' — use a public build directory')
    if(entry.isDirectory())walk(root,visit,p)
    else if(entry.isFile())visit(p)
    else throw Error('symlinks and special files are unsupported: '+p)
  }
}
function utf8(file){
  const data=readFileSync(file),s=data.toString('utf8')
  if(!Buffer.from(s).equals(data))throw Error('expected UTF-8 HTML in '+file)
  return s
}
function createTree(src,out,fn){
  const root=realpathSync(src)
  const dest=resolve(out)
  const parent=realpathSync(dirname(dest))
  if(parent===root||parent.startsWith(root+sep))throw Error('choose a destination outside the input tree')
  mkdirSync(dest)
  try{return fn(root,dest)}
  catch(error){rmSync(dest,{recursive:true,force:true});throw error}
}
export function importSite(input,out){
  const info=lstatSync(input)
  if(info.isFile()&&isPage(input)){
    writeFileSync(out,importDocument(utf8(input)),{flag:'wx'})
    return 'Imported one page into '+out
  }
  if(!info.isDirectory())throw Error('expected a local HTML file or public build directory')
  return createTree(input,out,(root,dest)=>{
    let pages=0,assets=0
    for(const dir of ['pages','assets'])mkdirSync(join(dest,dir))
    walk(root,p=>{
      const page=isPage(p),from=join(root,p)
      const to=page?join(dest,'pages',p+'.airweb'):join(dest,'assets',p)
      mkdirSync(dirname(to),{recursive:true})
      if(page){writeFileSync(to,importDocument(utf8(from)),{flag:'wx'});pages++}
      else{copyFileSync(from,to);assets++}
    })
    if(!pages)throw Error('no HTML pages found')
    return 'Imported '+pages+' pages and '+assets+' assets into '+out
  })
}

export function buildSite(input,out){
  if(!out)throw Error('provide a new output directory')
  return createTree(input,out,(root,dest)=>{
    if(!lstatSync(join(root,'pages')).isDirectory())throw Error('expected pages/')
    if(!lstatSync(join(root,'assets')).isDirectory())throw Error('expected assets/')
    let pages=0,assets=0
    walk(join(root,'pages'),p=>{
      if(!/\.html?\.airweb$/i.test(p))throw Error('expected .html.airweb page: '+p)
      const to=join(dest,p.slice(0,-7))
      mkdirSync(dirname(to),{recursive:true})
      writeFileSync(to,compile(utf8(join(root,'pages',p))),{flag:'wx'})
      pages++
    })
    if(!pages)throw Error('no pages to build')
    walk(join(root,'assets'),p=>{
      if(isPage(p))throw Error('move HTML into pages/: '+p)
      const to=join(dest,p)
      mkdirSync(dirname(to),{recursive:true})
      copyFileSync(join(root,'assets',p),to)
      assets++
    })
    return 'Built '+pages+' pages and '+assets+' assets in '+out
  })
}
