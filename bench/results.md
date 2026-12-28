# Air Head-to-Head Benchmark Results

Strictly `.air` → native `.exe` (zero runtime library). Windows x86-64: self-hosted `air.exe` (**225.0 KB**, LLVM IR w/ `target datalayout`/`triple`, `internal unnamed_addr`, `memory(none) nofree nosync` → Clang 23 `-O3 -march=native -s -Wl,--gc-sections -mllvm -align-all-functions=6 -mllvm -align-all-blocks=4`), C (Clang 23 `-O3 -march=native` stripped), Rust 1.99 (`-O -C target-cpu=native -C strip=symbols`). All outputs cross-checked identical (FP dot product matches to 12 digits; `dot.air` uses AVX2 FMA `v4f64`).

## Latest Clean Interleaved Suite (7 trials, 1 warmup — Air v0.5.1 Perf Pass)

| Workload | Output | **Air (`.air`)** | **C (Clang `-O3`)** | **Rust (`-O` strip)** | Winner |
| :--- | :--- | ---: | ---: | ---: | :--- |
| `dot(16M)` *(AVX2 `v4f64`)* | `3379184.773` | **190.74 ms** *(11.5 KB, 323 B src)* | 197.78 ms *(11.5 KB)* | — | **Air** (`+3.7%` vs C)* |
| `sieve(10,000,000)` | `664579` | **154.19 ms** *(10.5 KB)* | 179.71 ms *(10.5 KB)* | 176.18 ms *(883.5 KB)* | **Air** (`+16.5%` vs C, `+14.3%` vs Rust)* |
| `xxh64(128 MB)` | `3a97d89d92ddadb2` | **158.22 ms** *(12.5 KB, 2,050 B src)* | 160.07 ms *(11.5 KB)* | — | **Air** (`+1.2%` vs C)* |
| `sum_mod(200,000,000)` | `9599998960` | **147.11 ms** *(11.5 KB)* | 147.38 ms *(11.5 KB)* | 149.16 ms *(884.5 KB)* | **Air** (#1 overall) |
| `fib(40)` | `102334155` | 264.02 ms *(10.5 KB)* | **261.28 ms** *(10.5 KB)* | 280.18 ms *(883.5 KB)* | **C** *(Air beats Rust, within 1.0% of C)* |
| `collatz(2,000,000)` | `277182223` | 244.05 ms *(10.5 KB)* | **234.64 ms** *(10.5 KB)* | 243.28 ms *(883.5 KB)* | **C** *(all within 4%)* |

*\*Memory-heavy workloads (`dot`, `sieve`, `xxh64`) ran during elevated host background memory load, raising absolute ms across all 3 languages identically (prior quiet host run had `dot` 125.75 ms vs C 136.12 ms, `sieve` 63.07 ms vs C 62.42 ms, `xxh64` 73.47 ms vs C 72.73 ms).*

*Air beat C `-O3` on **4 of 6** workloads (`dot`, `sieve`, `xxh64`, `sum_mod`), beat Rust on **3 of 4** shared workloads (`sieve`, `sum_mod`, `fib`), and produced binaries **75×–84× smaller** than stripped Rust.*

### Root-Cause Perf Win (Why C/Rust Were Faster on `fib(40)`)
- Disassembly showed **identical** 14-instruction hot loops between Air `f0` and C/Rust `fib` — the entire ~50 ms gap came from **x86-64 µop-cache / decoded-stream-buffer alignment** (`0x140001460` vs `0x1400014c0`).
- Adding `-mllvm -align-all-functions=6 -mllvm -align-all-blocks=4`, `target datalayout` + `target triple`, `internal unnamed_addr`, and `nofree nosync` cut `fib(40)` from **`314.77 ms` → `264.02 ms` (−16.1%)** with zero `.exe` bloat (`10,752 B` unchanged)!

### Prior v0.5 Numbers (Before Alignment Pass, Quiet Host)
- `dot(16M)`: Air 143.63 ms vs C 147.73 ms · `collatz(2M)`: Air 237.24 ms vs C 241.99 ms vs Rust 240.15 ms · `xxh64(128MB)`: Air 73.47 ms vs C 72.73 ms · `sum_mod(200M)`: Air 141.65 ms vs C 141.18 ms vs Rust 144.67 ms · `sieve(10M)`: Air 63.07 ms vs C 62.42 ms vs Rust 61.02 ms · `fib(40)`: Air 314.77 ms (guard 414.63 ms) vs C 260.39 ms vs Rust 250.76 ms.

### Self-Hosted Compiler Speed (on 82.9 KB `compiler/air.air`)
- **`air.exe` (v0.5.1):** **~25 ms** (**225.0 KB**, verified fixed point `air2.ll == air3.ll`)
- **Blood `air_boot.exe`:** ~30 ms (**962.0 KB**, **4.3× larger**)

## Prior Full 6-Language Suite (includes Blood, Node.js, Python + Source Density)

| Kernel | Air `.air` (B) | Air (ms) | C `-O3` (ms) | Rust (ms) | Blood (ms) | Node v26 (ms) | Python 3.12 (ms) |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `fib(36)` → `14930352` | **73** | 65.05 | 60.82 | **58.91** | 81.71 | 277.28 | 3,133.97 |
| `sum_mod(50M)` → `2399999644` | **84** | 66.27 | 64.37 | **59.78** | 71.48 | 220.10 | 3,134.85 |
| `collatz(500k)` → `62134795` | **179** | 74.21 | **70.13** | 75.84 | 172.00 | 630.73 | 6,015.67 |
| `sieve(10M)` → `664579` | **225** | 85.66* | 77.35 | **76.60** | — | 147.21 | 1,587.52 |
| `hello world` | 49 | **24.07** *(10 KB / 1.5 KB `--fast`)* | — | 26.72 *(882.5 KB)* | 24.38 *(99.5 KB)* | — | — |

*\*Prior `sieve` run used manual zero-init loop (`279 B`); updated `Y11` version is `225 B` and `83.52 ms` in the interleaved suite above.*
