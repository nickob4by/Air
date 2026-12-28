import { readFileSync, writeFileSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)
const BLOOD = '/home/nickopgs/.local/lib/blood-browser/v5/v5-core'
const AIR = '/home/nickopgs/Projects/air-browser/air-browser'
const sites = JSON.parse(readFileSync('/home/nickopgs/browser-comparison/v5/sites.json', 'utf8'))

function median(arr) {
  if (!arr.length) return NaN
  const s = [...arr].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

async function testOne(name, bin, args, marker) {
  const t0 = performance.now()
  try {
    const { stdout } = await run(bin, args, { timeout: 20000, maxBuffer: 8 * 1024 * 1024 })
    const ms = performance.now() - t0
    const ok = stdout.length > 40 && stdout.includes(marker)
    return { name, ok, ms, bytes: stdout.length, err: ok ? null : (stdout.length <= 40 ? 'too short' : 'missing marker') }
  } catch (e) {
    const ms = performance.now() - t0
    const msg = (e.stderr || e.message || 'error').trim().split('\n')[0].slice(0, 50)
    return { name, ok: false, ms, bytes: 0, err: e.killed ? 'timeout' : msg }
  }
}

const rows = []
console.log('Site                                         | Blood (ms)     | Air (ms)       | Winner / Notes')
console.log('-'.repeat(105))

for (let i = 0; i < sites.length; i++) {
  const [hostPath, marker] = sites[i]
  const url = 'https://' + hostPath
  const pair = i % 2 === 0
    ? [['blood', BLOOD, ['engine', url]], ['air', AIR, ['engine', url, '4000']]]
    : [['air', AIR, ['engine', url, '4000']], ['blood', BLOOD, ['engine', url]]]

  const res = {}
  for (const [name, bin, args] of pair) {
    res[name] = await testOne(name, bin, args, marker)
  }

  const b = res.blood
  const a = res.air
  rows.push({ site: hostPath, marker, blood: b, air: a })

  const bStr = b.ok ? `${b.ms.toFixed(0).padStart(5)} ms (OK)` : `FAIL: ${(b.err || '').slice(0, 8)}`
  const aStr = a.ok ? `${a.ms.toFixed(0).padStart(5)} ms (OK)` : `FAIL: ${(a.err || '').slice(0, 8)}`
  let note = ''
  if (b.ok && a.ok) {
    note = a.ms < b.ms ? `Air ${(b.ms / a.ms).toFixed(2)}x faster` : `Blood ${(a.ms / b.ms).toFixed(2)}x faster`
  } else if (a.ok && !b.ok) {
    note = `Air ONLY (${b.err})`
  } else if (b.ok && !a.ok) {
    note = `Blood ONLY (${a.err})`
  } else {
    note = `Both fail (B:${b.err} | A:${a.err})`
  }
  console.log(`${hostPath.padEnd(44)} | ${bStr.padEnd(14)} | ${aStr.padEnd(14)} | ${note}`)
}

const bPass = rows.filter(r => r.blood.ok).length
const aPass = rows.filter(r => r.air.ok).length
const matched = rows.filter(r => r.blood.ok && r.air.ok)
const bMed = median(matched.map(r => r.blood.ms))
const aMed = median(matched.map(r => r.air.ms))
const bAllMed = median(rows.filter(r => r.blood.ok).map(r => r.blood.ms))
const aAllMed = median(rows.filter(r => r.air.ok).map(r => r.air.ms))

console.log('\n=== SUMMARY ===')
console.log(`Blood v5-core engine : ${bPass}/${sites.length} valid | median ${bAllMed.toFixed(0)} ms overall | ${bMed.toFixed(0)} ms matched (${matched.length})`)
console.log(`Air browser engine   : ${aPass}/${sites.length} valid | median ${aAllMed.toFixed(0)} ms overall | ${aMed.toFixed(0)} ms matched (${matched.length})`)
if (matched.length) {
  console.log(`Matched ratio        : ${aMed < bMed ? `Air ${(bMed / aMed).toFixed(2)}x faster` : `Blood ${(aMed / bMed).toFixed(2)}x faster`}`)
}

writeFileSync('/home/nickopgs/Projects/air-browser/live-results.json', JSON.stringify(rows, null, 2))
