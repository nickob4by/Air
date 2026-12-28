import { createServer } from 'node:http'
import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import { writeFileSync, statSync } from 'node:fs'
import { createInterface } from 'node:readline'

const run = promisify(execFile)

const BLOOD = '/home/nickopgs/.local/lib/blood-browser/v5/v5-core'
const AIR = '/home/nickopgs/Projects/air-browser/air-browser'
const TMP = '/home/nickopgs/Projects/air-browser'

function median(arr) {
  const s = [...arr].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

function makeHtml(count) {
  return (
    '<!doctype html><html><head><title>Fixture ' + count + '</title>' +
    '<style>.x{color:blue}</style><script>var secret="NO";</script></head><body>' +
    ('<a href="#test">Hello 商品 🍎 ' + 'x'.repeat(46) + '</a> ').repeat(count) +
    '<p>End</p></body></html>'
  )
}

// 1. Binary sizes
console.log('=== 1. BINARY SIZE ===')
const bloodSize = statSync(BLOOD).size
const airSize = statSync(AIR).size
console.log(`Blood v5-core : ${(bloodSize / 1024 / 1024).toFixed(2)} MB (${bloodSize} bytes)`)
console.log(`Air browser   : ${(airSize / 1024).toFixed(1)} KB (${airSize} bytes)`)
console.log(`Ratio         : ${(bloodSize / airSize).toFixed(1)}x smaller\n`)

// Generate fixtures on disk
const counts = [10, 1000, 10000]
const sizes = [4000, 100000]
for (const c of counts) {
  writeFileSync(`${TMP}/fixture-${c}.html`, makeHtml(c))
}

// 2. Start local HTTP server
const server = createServer((req, res) => {
  const c = Number(req.url.slice(1)) || 10
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
  res.end(makeHtml(c))
})
await new Promise(r => server.listen(0, '127.0.0.1', r))
const port = server.address().port

// Helper for warm Blood engine-mcp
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
  // 2. Cold CLI engine (HTTP loopback -> parse -> snapshot -> stdout)
  console.log('=== 2. COLD CLI ENGINE (HTTP loopback, median ms, 10 runs, 2 warmups) ===')
  console.log('Links  | Blood ms | Air (curl) ms | Winner')
  for (const c of counts) {
    const url = `http://127.0.0.1:${port}/${c}`
    const bTimes = []
    const aTimes = []
    for (let i = -2; i < 10; i++) {
      let t = performance.now()
      await run(BLOOD, ['engine', url])
      const bt = performance.now() - t

      t = performance.now()
      await run(AIR, ['engine', url, '4000'])
      const at = performance.now() - t

      if (i >= 0) { bTimes.push(bt); aTimes.push(at) }
    }
    const bm = median(bTimes)
    const am = median(aTimes)
    const winner = am < bm ? `Air ${(bm / am).toFixed(2)}x faster` : `Blood ${(am / bm).toFixed(2)}x faster`
    console.log(`${String(c).padEnd(6)} | ${bm.toFixed(2).padStart(8)} | ${am.toFixed(2).padStart(13)} | ${winner}`)
  }

  // 3. Cold Air file parse+snapshot vs Blood engine-mcp warm snapshot
  console.log('\n=== 3. ENGINE PARSE+SNAPSHOT (pure CPU, 40 iterations after warmup) ===')
  console.log('Links  | Budget  | Blood warm snap (ms) | Air parse+snap (ms) | Air file+cold (ms) | Speedup (Air vs Blood)')
  const mcp = startBloodMcp()
  await mcp.call('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'bench', version: '1' } })

  for (const c of counts) {
    const url = `http://127.0.0.1:${port}/${c}`
    await mcp.tool('browser_navigate', { url })
    const filePath = `${TMP}/fixture-${c}.html`

    for (const sz of sizes) {
      // Warmup Blood
      for (let i = 0; i < 4; i++) await mcp.tool('browser_snapshot', { max_chars: sz })
      const bTimes = []
      for (let i = 0; i < 40; i++) {
        const t = performance.now()
        await mcp.tool('browser_snapshot', { max_chars: sz })
        bTimes.push(performance.now() - t)
      }
      const bm = median(bTimes)

      // Air in-process parse+snapshot (Y38 monotonic ns inside air-browser)
      const { stdout: out } = await run(AIR, ['bench', filePath, '40', String(sz)])
      const nsMatch = out.match(/BENCH_NS:\s*(\d+)/)
      const airPerIterMs = nsMatch ? Number(nsMatch[1]) / 1e6 / 40 : NaN

      // Air cold process (spawn + open file + read + parse + snapshot + print)
      const cTimes = []
      for (let i = -2; i < 10; i++) {
        const t = performance.now()
        await run(AIR, ['file', filePath, String(sz)])
        const dt = performance.now() - t
        if (i >= 0) cTimes.push(dt)
      }
      const acm = median(cTimes)

      console.log(
        `${String(c).padEnd(6)} | ${String(sz).padEnd(7)} | ${bm.toFixed(3).padStart(20)} | ${airPerIterMs.toFixed(4).padStart(19)} | ${acm.toFixed(3).padStart(18)} | ${(bm / airPerIterMs).toFixed(1)}x (in-proc) / ${(bm / acm).toFixed(2)}x (cold)`
      )
    }
  }
  await mcp.close()

  // 4. Peak RSS memory on 10,000-link fixture
  console.log('\n=== 4. PEAK RSS MEMORY (10,000 links, /usr/bin/time) ===')
  try {
    const bloodRss = (await run('sh', ['-c', `python3 -c 'import subprocess,resource; subprocess.run(["${BLOOD}","engine","http://127.0.0.1:${port}/10000"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); print(resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss)'`])).stdout.trim()
    const airRss = (await run('sh', ['-c', `python3 -c 'import subprocess,resource; subprocess.run(["${AIR}","file","${TMP}/fixture-10000.html","4000"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); print(resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss)'`])).stdout.trim()
    const airHttpRss = (await run('sh', ['-c', `python3 -c 'import subprocess,resource; subprocess.run(["${AIR}","engine","http://127.0.0.1:${port}/10000","4000"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); print(resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss)'`])).stdout.trim()
    console.log(`Blood engine (HTTP 10k) : ${bloodRss} KB (${(Number(bloodRss) / 1024).toFixed(2)} MB)`)
    console.log(`Air file (local 10k)    : ${airRss} KB (${(Number(airRss) / 1024).toFixed(2)} MB)`)
    console.log(`Air engine (HTTP 10k)   : ${airHttpRss} KB (${(Number(airHttpRss) / 1024).toFixed(2)} MB)`)
  } catch (e) {
    console.log('RSS probe error:', e.message)
  }
} finally {
  server.close()
}
