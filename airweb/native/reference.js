const fs=require('node:fs')
import('../airweb.mjs').then(({compile})=>process.stdout.write(compile(fs.readFileSync(process.argv[2],'utf8'))))
