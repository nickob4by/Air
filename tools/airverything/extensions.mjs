import {importSite} from '../../airweb/site.mjs'
import {liftFile} from './lift.mjs'
import {parseArgs} from 'node:util'
try {
  const [cmd,input,...args]=process.argv.slice(2)
  const {values:v}=parseArgs({args,options:{
    output:{type:'string',short:'o'},
    ...(cmd==='lift'?{function:{type:'string'},params:{type:'string'}}:{})
  }})
  if(!input||!v.output)throw Error('provide input and -o destination, see airv --help')
  if(cmd==='site')console.log(importSite(input,v.output))
  else if(cmd==='lift')console.log(liftFile(input,v.output,v.function,v.params))
  else throw Error('unknown command')
}catch(e){console.error('airv:',e.message);process.exitCode=1}
