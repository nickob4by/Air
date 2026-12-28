import { createServer } from 'node:http'
import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import { createHash, randomBytes } from 'node:crypto'
import { writeFileSync, readFileSync, unlinkSync } from 'node:fs'
import { createInterface } from 'node:readline'

const run = promisify(execFile)
const BLOOD = '/home/nickopgs/.local/lib/blood-browser/v5/v5-core'
const AIR = '/home/nickopgs/Projects/air-browser/air-browser'
const TMP = '/home/nickopgs/Projects/air-browser'

const sha256 = buf => createHash('sha256').update(buf).digest('hex')
function median(arr) {
  const s = [...arr].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

// 1 MB random binary fixture
const payload1MB = randomBytes(1024 * 1024)
const expectedHash = sha256(payload1MB)
const uploadSrc = `${TMP}/upload-src.bin`
const dlAir = `${TMP}/dl-air.bin`
const dlCurl = `${TMP}/dl-curl.bin`
writeFileSync(uploadSrc, payload1MB)

let lastUploadHash = null
let lastFormBody = null

const server = createServer((req, res) => {
  if (req.url === '/form' && req.method === 'GET') {
    const html = '<title>Form Page</title><a href="/dest">Next Page</a><form method="POST" action="/submit"><input name="name" id="name" type="text"><button type="submit">Send</button></form>'
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': Buffer.byteLength(html) })
    return res.end(html)
  }
  if (req.url === '/dest' && req.method === 'GET') {
    const html = '<title>Destination</title><h1>Arrived OK</h1>'
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': Buffer.byteLength(html) })
    return res.end(html)
  }
  if (req.url === '/submit' && req.method === 'POST') {
    const chunks = []
    req.on('data', c => chunks.push(c))
    req.on('end', () => {
      lastFormBody = Buffer.concat(chunks).toString('utf8')
      const html = `<title>Submitted</title><h1>OK: ${lastFormBody}</h1>`
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': Buffer.byteLength(html) })
      res.end(html)
    })
    return
  }
  if (req.url === '/file.bin' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': payload1MB.length })
    return res.end(payload1MB)
  }
  if (req.url === '/upload' && req.method === 'POST') {
    const chunks = []
    req.on('data', c => chunks.push(c))
    req.on('end', () => {
      const body = Buffer.concat(chunks)
      const ct = req.headers['content-type'] || ''
      const bm = ct.match(/boundary=([^\s;]+)/)
      if (bm) {
        const sep = Buffer.from('\r\n\r\n')
        const endMark = Buffer.from('\r\n--' + bm[1])
        const hEnd = body.indexOf(sep)
        if (hEnd >= 0) {
          const start = hEnd + 4
          const stop = body.indexOf(endMark, start)
          if (stop >= 0) lastUploadHash = sha256(body.subarray(start, stop))
        }
      }
      const html = `<title>Uploaded</title><h1>HASH=${lastUploadHash}</h1>`
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': Buffer.byteLength(html) })
      res.end(html)
    })
    return
  }
  res.writeHead(404)
  res.end('not found')
})

await new Promise(r => server.listen(0, '127.0.0.1', r))
const base = `http://127.0.0.1:${server.address().port}`

function startBloodMcp() {
  const proc = spawn(BLOOD, ['engine-mcp'], { stdio: ['pipe', 'pipe', 'pipe'] })
  const rl = createInterface({ input: proc.stdout })
  let nextId = 1
  const pending = new Map()
  rl.on('line', line => {
    try {
      const msg = JSON.parse(line)
      const fn = pending.get(msg.id)
      if (fn) { pending.delete(msg.id); fn(msg) }
    } catch {}
  })
  const call = (method, params) => new Promise((resolve, reject) => {
    const id = nextId++
    pending.set(id, msg => msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result))
    proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
  })
  return {
    call,
    async tool(name, args) {
      const r = await call('tools/call', { name, arguments: args })
      return r?.content?.[0]?.text ?? JSON.stringify(r)
    },
    close() { proc.kill(); return new Promise(r => proc.on('exit', r)) }
  }
}

try {
  // 0. HTTP/1.0 clean output check
  console.log('=== 0. HTTP/1.0 CLEAN LOOPBACK VERIFY ===')
  const { stdout: cleanOut } = await run(AIR, ['engine', `${base}/dest`, '4000'])
  console.log(cleanOut.trim())
  console.log('Clean (no chunk markers):', !cleanOut.includes('5b') && cleanOut.includes('Arrived OK'))

  // 1. Form fill & submit (POST)
  console.log('\n=== 1. FORM FILL & SUBMIT (10 runs after 2 warmups, median ms) ===')
  const mcp = startBloodMcp()
  await mcp.call('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'bench', version: '1' } })

  const bFormTimes = []
  const aFormTimes = []
  let bFormOk = false, aFormOk = false
  for (let i = -2; i < 10; i++) {
    let t = performance.now()
    await mcp.tool('browser_navigate', { url: `${base}/form` })
    await mcp.tool('browser_fill', { selector: '#name', value: 'Alice' })
    const bClickRes = await mcp.tool('browser_click', { selector: 'button' })
    const bt = performance.now() - t
    if (i === 0) bFormOk = String(bClickRes).includes('Alice') || (lastFormBody || '').includes('Alice')

    lastFormBody = null
    t = performance.now()
    const { stdout: aPostRes } = await run(AIR, ['post', `${base}/submit`, 'name=Alice'])
    const at = performance.now() - t
    if (i === 0) aFormOk = aPostRes.includes('OK: name=Alice') && lastFormBody === 'name=Alice'

    if (i >= 0) { bFormTimes.push(bt); aFormTimes.push(at) }
  }
  console.log(`Blood engine-mcp (nav+fill+click) : ${median(bFormTimes).toFixed(2)} ms | verified=${bFormOk}`)
  console.log(`Air native TCP (post form)        : ${median(aFormTimes).toFixed(2)} ms | verified=${aFormOk}`)
  console.log(`Speedup                           : ${(median(bFormTimes) / median(aFormTimes)).toFixed(2)}x`)

  // 2. Link click navigation
  console.log('\n=== 2. LINK NAVIGATION (10 runs after 2 warmups, median ms) ===')
  const bNavTimes = []
  const aNavTimes = []
  let bNavOk = false, aNavOk = false
  for (let i = -2; i < 10; i++) {
    let t = performance.now()
    await mcp.tool('browser_navigate', { url: `${base}/form` })
    const snap = await mcp.tool('browser_snapshot', { max_chars: 4000 })
    const navRes = await mcp.tool('browser_click', { ref: '@e1' })
    const bt = performance.now() - t
    if (i === 0) bNavOk = String(navRes).includes('Destination') || String(navRes).includes('dest')

    t = performance.now()
    const { stdout: s1 } = await run(AIR, ['engine', `${base}/form`, '4000'])
    const m = s1.match(/\[@e1\].*->\s*(\S+)/)
    const { stdout: s2 } = await run(AIR, ['engine', `${base}${m ? m[1] : '/dest'}`, '4000'])
    const at = performance.now() - t
    if (i === 0) aNavOk = s2.includes('Arrived OK')

    if (i >= 0) { bNavTimes.push(bt); aNavTimes.push(at) }
  }
  await mcp.close()
  console.log(`Blood engine-mcp (nav+snap+click) : ${median(bNavTimes).toFixed(2)} ms | verified=${bNavOk}`)
  console.log(`Air native TCP (get+parse+get)    : ${median(aNavTimes).toFixed(2)} ms | verified=${aNavOk}`)
  console.log(`Speedup                           : ${(median(bNavTimes) / median(aNavTimes)).toFixed(2)}x`)

  // 3. Binary file download (1 MB)
  console.log('\n=== 3. BINARY FILE DOWNLOAD (1 MB, 10 runs after 2 warmups, median ms) ===')
  const aDlTimes = []
  const cDlTimes = []
  for (let i = -2; i < 10; i++) {
    let t = performance.now()
    await run(AIR, ['download', `${base}/file.bin`, dlAir])
    const at = performance.now() - t

    t = performance.now()
    await run('curl', ['-sS', '-o', dlCurl, `${base}/file.bin`])
    const ct = performance.now() - t

    if (i >= 0) { aDlTimes.push(at); cDlTimes.push(ct) }
  }
  const airDlHashOk = sha256(readFileSync(dlAir)) === expectedHash
  const curlDlHashOk = sha256(readFileSync(dlCurl)) === expectedHash
  console.log(`Air native TCP download (1 MB)    : ${median(aDlTimes).toFixed(2)} ms | sha256_ok=${airDlHashOk}`)
  console.log(`curl download (1 MB)              : ${median(cDlTimes).toFixed(2)} ms | sha256_ok=${curlDlHashOk}`)
  console.log(`Speedup                           : ${(median(cDlTimes) / median(aDlTimes)).toFixed(2)}x`)

  // 4. System file upload (1 MB multipart/form-data)
  console.log('\n=== 4. SYSTEM FILE UPLOAD (1 MB multipart, 10 runs after 2 warmups, median ms) ===')
  const aUpTimes = []
  const cUpTimes = []
  let aUpOk = false, cUpOk = false
  for (let i = -2; i < 10; i++) {
    lastUploadHash = null
    let t = performance.now()
    await run(AIR, ['upload', `${base}/upload`, 'file', uploadSrc])
    const at = performance.now() - t
    if (i === 0) aUpOk = lastUploadHash === expectedHash

    lastUploadHash = null
    t = performance.now()
    await run('curl', ['-sS', '-F', `file=@${uploadSrc}`, `${base}/upload`])
    const ct = performance.now() - t
    if (i === 0) cUpOk = lastUploadHash === expectedHash

    if (i >= 0) { aUpTimes.push(at); cUpTimes.push(ct) }
  }
  console.log(`Air native TCP upload (1 MB)      : ${median(aUpTimes).toFixed(2)} ms | sha256_ok=${aUpOk}`)
  console.log(`curl -F upload (1 MB)             : ${median(cUpTimes).toFixed(2)} ms | sha256_ok=${cUpOk}`)
  console.log(`Speedup                           : ${(median(cUpTimes) / median(aUpTimes)).toFixed(2)}x`)
} finally {
  server.close()
  for (const f of [uploadSrc, dlAir, dlCurl]) { try { unlinkSync(f) } catch {} }
}
