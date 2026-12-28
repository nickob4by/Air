# Air

An ultra-light, human-opaque, AI-native programming language — **self-hosted in `.air`**, compiled to tiny native Windows x86-64 binaries via LLVM IR + Clang `-O3` (plus an optional zero-Clang direct x86-64 `--fast` backend in `bootstrap/`).

- **Zero names, zero comments, zero whitespace** outside raw `ks` byte strings.
- **Self-hosted compiler:** [compiler/air.air](compiler/air.air) (**80.9 KB**) compiles itself to a verified fixed point (`air2.ll == air3.ll`) → **`air.exe` (225.0 KB)** with full CFG dominator bitsets, exact `E04`–`E08` byte offsets, optional `--guard` safety traps, multi-file merge, narrow scalars (`b`/`d`/`w`/`e`), AVX2 SIMD (`W`/`D`), casts `C`, select `Q`, `Y0`–`Y37` intrinsics, `internal unnamed_addr` + `memory(none) nofree nosync`, and 64 B function / 16 B block alignment.
- **Tiny native outputs:** `hello.exe` is **10.0 KB** via Clang `-O3` (**1.5 KB** via `--fast` zero-Clang PE32+ emitter).
- **AI-native hints:** explicit `!` (`nsw`/`nuw`/`fast`) flags, `T+`/`T-` branch probability weights (`!prof`), bitwise/shift ops, and compact `E0x@offset` error codes.

## Quick Start

```powershell
# Verify an .air file (prints OK or E<dd>@<offset>)
.\air.exe check .\examples\hello.air

# Emit LLVM IR
.\air.exe ir .\examples\fib.air --raw

# Compile to a lean stripped -O3 native executable
.\air.exe build .\examples\hello.air -o .\hello.exe
.\hello.exe   # hello world

# Compile with recursive fib (73 B source -> 10.5 KB exe)
.\air.exe build .\examples\fib.air -o .\fib.exe
.\fib.exe 40  # 102334155
```

> **AI Agents:** Read [spec/agent.md](spec/agent.md) (1-page reference with verified templates) and [spec/v0.1.md](spec/v0.1.md).
> **Requirements:** Windows x86-64 with `clang` on `PATH` for default `air.exe build` (LLVM `-O3`). The optional zero-Clang `--fast` backend lives in `bootstrap/codegen_x64.blood`.

## Benchmarks (Windows x86-64)

Full report & runner: [bench/results.md](bench/results.md), [bench/run_bench.ps1](bench/run_bench.ps1). Clean 7-trial interleaved medians; all outputs cross-checked identical.

| Workload | Air `.air` (B) | **Air (ms / Exe)** | **C Clang `-O3` (ms)** | **Rust `-O` strip (ms / Exe)** | Winner |
| :--- | ---: | ---: | ---: | ---: | :--- |
| `dot(16M)` *(AVX2)* | **323** | **190.74** *(11.5 KB)* | 197.78 *(11.5 KB)* | — | **Air** (`+3.7%` vs C)* |
| `sieve(10,000,000)` | **225** | **154.19** *(10.5 KB)* | 179.71 *(10.5 KB)* | 176.18 *(883.5 KB)* | **Air** (`+16.5%` vs C)* |
| `xxh64(128 MB)` | 2,050 | **158.22** *(12.5 KB)* | 160.07 *(11.5 KB)* | — | **Air** (`+1.2%` vs C)* |
| `sum_mod(200,000,000)` | **87** | **147.11** *(11.5 KB)* | 147.38 *(11.5 KB)* | 149.16 *(884.5 KB)* | **Air** (#1 overall) |
| `fib(40)` | **77** | 264.02 *(10.5 KB)* | **261.28** *(10.5 KB)* | 280.18 *(883.5 KB)* | **C** *(Air beats Rust, within 1.0%)* |
| `collatz(2,000,000)` | **186** | 244.05 *(10.5 KB)* | **234.64** *(10.5 KB)* | 243.28 *(883.5 KB)* | **C** *(all within 4%)* |
| `hello world` | 49 | **24.07** *(10.0 KB / 1.5 KB `--fast`)* | — | 26.72 *(882.5 KB)* | **Air** |

## Air for Webapps & Websites (`air_wasm` + `--wasm`)

**`air_wasm.air`** ([air_wasm.air](air_wasm.air), **45.2 KB pure `.air`** → `air_wasm.exe`) is a **direct, zero-Clang, zero-Rust, zero-LLVM WebAssembly binary compiler**. It compiles `.air` straight to ultra-tiny **`.wasm`** modules (`200–756 B`) with:
- Structured `loop`/`if`/`else`/`br` stackifier (with `br_table` fallback for irreducible CFGs)
- **`f64`/`f32` arithmetic, comparisons, casts, `Y22` `sqrt`, and typed `l`/`w` linear-memory loads/stores**
- **WebAssembly SIMD128 (`v128` / `f64x2` pairs)** lowering Air AVX2 `D` (`v4f64`) intrinsics (`Y29`, `Y31`, `Y36`, `Y37`)
- **Multi-parameter functions** + exported `alloc(bytes)` (with auto `memory.grow`), `resetHeap()`, `memory`, and zero-copy `writeF64`/`readF64`/`writeBytes`/`readBytes` helpers in `.wasm.mjs` + `.wasm.d.ts`

```powershell
# Build the pure-.air WebAssembly compiler once
.\air.exe build .\air_wasm.air -o .\air_wasm.exe

# Compile any .air directly to .wasm + .wasm.mjs + .wasm.d.ts
.\air_wasm.exe .\bench\dot.air -o .\dot.wasm --name dot --js

# Or rewrite TypeScript / JS / Python / C straight to WebAssembly via Airverything
.\airverything.exe rewrite .\sieve.ts --wasm -o .\sieve.wasm
```

```ts
// Use directly in React, Next.js, Vite, TypeScript, or vanilla HTML (zero-copy typed arrays!):
import { exports as w, writeF64, resetHeap } from "./dot.wasm.mjs";
resetHeap();
const aPtr = writeF64(a), bPtr = writeF64(b);
const result = w.f1(aPtr, bPtr, BigInt(a.length));
```

Measured **Air `.wasm`** vs **Node.js V8 JS** (`air_wasm.exe` / `airverything.exe rewrite --wasm`):

| Kernel | `.wasm` Size | V8 JS (ms) | **Air `.wasm` (ms)** | Speedup |
| :--- | ---: | ---: | ---: | :--- |
| `collatz(500k)` *(TS → Air → Wasm)* | **`295 B`** | `591.77` | **`111.42`** | **`5.31×` faster** |
| `sumMod(50M)` *(TS → Air → Wasm)* | **`180 B`** | `180.69` | **`45.73`** | **`3.95×` faster** |
| `fib(38)` *(TS → Air → Wasm)* | **`170 B`** | `399.76` | **`122.21`** | **`3.27×` faster** |
| `dot_f1(1M)` *(SIMD128 `f64x2`, zero-copy)* | **`756 B`** | `3.50` | **`1.45`** | **`2.41×` faster** |
| `sieve(2M)` *(TS → Air → Wasm)* | **`420 B`** | `9.14` | **`5.08`** | **`1.80×` faster** |
| `hypot(3, 4)` *(multi-param `f64` + `Y22`)* | **`200 B`** | — | `5.0` (exact) | verified |

## Airverything (100% Pure `.air` Rewriter)

**Airverything** ([airverything/airverything.air](airverything/airverything.air), **44.8 KB pure `.air`** → native `airverything.exe`, **zero Python/Node runtime**) rewrites Python (`.py`), JavaScript (`.js`), TypeScript (`.ts`), and C (`.c`) programs into compact, native `.air` v0.5.2 executables or browser `.wasm` modules. Powered by Air's new OS intrinsics (`Y38` monotonic nanosecond clock, `Y39` `_popen`, `Y40` `_pclose`), it handles lexing, parsing, SSA emission, `air.exe check`/`build`, `air_wasm.exe --wasm`, differential output verification, interleaved benchmarking, repository scanning, and AI rewrite packet generation completely natively in `.air`.

```powershell
# Build Airverything natively with self-hosted air.exe (zero external deps)
.\air.exe build .\airverything\airverything.air -o .\airverything.exe

# Rewrite, verify identical output, and benchmark using native Y38 clock
.\airverything.exe rewrite .\bench\collatz.py --args 50000 --bench

# Optional --guard safety traps (overflow, div0, null, UAF, bounds)
.\airverything.exe rewrite .\bench\sieve.py --guard --args 100000 --verify

# Scan a file or directory natively via Y39/Y40 (AUTO / AI-ASSIST)
.\airverything.exe scan .\bench

# Generate an AI-agent rewrite packet grounded in spec/agent.md
.\airverything.exe prompt .\bench\dot.c -o dot_packet.md

# Verify/benchmark any rewritten executable against original
.\airverything.exe verify .\bench\sum_mod.c .\sum_mod.exe --args 50000000 --bench
```

Measured end-to-end results from `.\airverything.exe` (`12/12 AUTO` in `bench/`, all outputs cross-checked identical via `Y39`/`Y40` + timed with `Y38`):
- `collatz.py` → `193 B` `.air` (**`10.43×` faster** than Python, `578.67 ms` → `55.47 ms`)
- `sum_mod.py` → `81 B` `.air` (**`6.25×` faster** than Python, `337.28 ms` → `53.93 ms`)
- `fib.py` → `80 B` `.air` (**`3.49×` faster** than Python, `224.47 ms` → `64.24 ms`)
- `collatz.js` → `200 B` `.air` (**`3.22×` faster** than Node.js, `249.47 ms` → `77.32 ms`)
- `sieve.js` → `254 B` `.air` (**`2.29×` faster** than Node.js, `123.72 ms` → `54.01 ms`)
- `sum_mod.c` → `81 B` `.air` (**`1.01×` faster** than Clang `-O3`, `86.42 ms` → `84.87 ms`)
- `fib.c` → `80 B` `.air` (**`1.01×` faster** than Clang `-O3`, `87.01 ms` → `85.71 ms`)

## Repository Layout

```text
air_wasm.air        Direct zero-Clang Air -> WebAssembly (.wasm) compiler (33.6 KB)
airverything/
  airverything.air  100% pure .air rewriter, scanner, verifier & benchmarker (44.8 KB)
compiler/
  air.air         Self-hosted Air compiler (80.9 KB, pure .air)
lib/
  buf.air         Growable byte buffer (509 B)
  crc32.air       IEEE 802.3 CRC32 using native u32 'w' (352 B)
  json_scan.air   JSON structural/string token scanner (503 B)
  map.air         Open-addressed u64->u64 hash map (819 B)
  xxh64.air       XXH64 hash (2,050 B, 5/5 official vectors)
spec/
  v0.1.md         Language specification & error codes
  agent.md        1-page AI agent prompt / reference sheet
examples/
  hello.air       49 B Hello World
  fib.air         73 B recursive Fibonacci
  fib_iter.air    83 B iterative Fibonacci (block args)
bench/
  *.air / .c / .rs / .js / .py / blood_bench/
  run_bench.ps1   Reproducible benchmark runner
  results.md      Measured benchmark report
bootstrap/
  *.blood         Original Blood bootstrap compiler, oracle VM,
                  fuzz tests, and direct x86-64 PE32+ (--fast) backend
```

## Hello World (49 bytes)

```text
A1Fi:B:ks12:hello world
;ki12;Y9(0,1);Y6();ki0;R4
```

## Rebuild from Bootstrap (optional)

```powershell
cd bootstrap
blood test
blood check
blood build --release -o air_boot.exe
.\air_boot.exe build ..\compiler\air.air -o ..\air.exe
```

Note: `.exe` binaries are gitignored. Either build `air.exe` from `bootstrap/` above or attach the prebuilt 225.0 KB `air.exe` as a GitHub Release asset.
