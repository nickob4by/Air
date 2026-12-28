const fs = require('node:fs')
const {stripTypeScriptTypes} = require('node:module')
const source = fs.readFileSync(process.argv[2],'utf8')
const html = source.replace(/<script>([\s\S]*?)<\/script>/, (_,ts) =>
  '<script>'+stripTypeScriptTypes(ts).replace(/ +(?=[=,)])/g,' ')+'</script>')
fs.writeFileSync(process.argv[3],html)
