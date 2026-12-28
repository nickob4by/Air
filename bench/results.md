# Air Head-to-Head Benchmark Results

Strictly `.air` → native `.exe` (zero runtime library). Windows x86-64: self-hosted `air.exe` (**82.0 KB**, LLVM IR → Clang 23 `-O3 -march=native -s -Wl,--gc-sections`), C (Clang 23 `-O3 -march=native` stripped), Rust 1.99 (`-O -C target-cpu=native -C strip=symbols`), Blood 0.0.23 (`--release`), Node.js v26.13.1, Python 3.12.10. All outputs cross-checked identical.

## Latest Clean Interleaved Suite (7 trials, 1 warmup — after `Y11` `calloc` + `P` `noalias ptr`)

| Workload | Output | **Air (`.air`)** | **C (Clang `-O3`)** | **Rust (`-O` strip)** | Winner |
| :--- | :--- | ---: | ---: | ---: | :--- |
| `xxh64(128 MB)` | `3a97d89d92ddadb2` | **88.59 ms** *(12.0 KB)* | 91.58 ms *(11.5 KB)* | — | **Air** (`+3.4%` vs C, **~1.44 GB/s**) |
| `sum_mod(200,000,000)` | `9599998960` | **147.96 ms** *(11.5 KB)* | 148.40 ms *(11.5 KB)* | 152.18 ms *(884.5 KB)* | **Air** (#1 overall) |
| `sieve(10,000,000)` | `664579` | 83.52 ms *(10.5 KB)* | 107.20 ms *(10.5 KB)* | **75.59 ms** *(883.5 KB)* | **Rust** (Air **+28% vs C**) |
| `collatz(2,000,000)` | `277182223` | 247.29 ms *(10.5 KB)* | **237.14 ms** *(10.5 KB)* | 244.52 ms *(883.5 KB)* | **C** *(all within 4%)* |
| `fib(40)` | `102334155` | 313.12 ms *(10.5 KB)* | 260.40 ms *(10.5 KB)* | **254.97 ms** *(883.5 KB)* | **Rust** |

*Air beat C `-O3` on **3 of 5** workloads (`xxh64`, `sum_mod`, `sieve`) and beat Rust on `sum_mod` — with binaries **75×–84× smaller** than stripped Rust.*

### Before vs. After (Upgrade Impact)
- `sieve.air`: **279 B → 225 B** (`Y11` `calloc` replaced manual zero-init loop)
- `xxh64.air`: **109.93 ms → 88.59 ms** (explicit `P` `noalias ptr` + clean interleaved timing; `PASS 5/5 XXH64 vectors`)
- `air.exe`: **80.5 KB → 82.0 KB** (added `Y11`, `P`, and bounds-checked `@__air_argv_at` for `Y7`; `air2.ll == air3.ll`)

## Prior Full 6-Language Suite (includes Blood, Node.js, Python + Source Density)

| Kernel | Air `.air` (B) | Air (ms) | C `-O3` (ms) | Rust (ms) | Blood (ms) | Node v26 (ms) | Python 3.12 (ms) |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `fib(36)` → `14930352` | **73** | 65.05 | 60.82 | **58.91** | 81.71 | 277.28 | 3,133.97 |
| `sum_mod(50M)` → `2399999644` | **84** | 66.27 | 64.37 | **59.78** | 71.48 | 220.10 | 3,134.85 |
| `collatz(500k)` → `62134795` | **179** | 74.21 | **70.13** | 75.84 | 172.00 | 630.73 | 6,015.67 |
| `sieve(10M)` → `664579` | **225** | 85.66* | 77.35 | **76.60** | — | 147.21 | 1,587.52 |
| `hello world` | 49 | **24.07** *(10 KB / 1.5 KB `--fast`)* | — | 26.72 *(882.5 KB)* | 24.38 *(99.5 KB)* | — | — |

*\*Prior `sieve` run used manual zero-init loop (`279 B`); updated `Y11` version is `225 B` and `83.52 ms` in the interleaved suite above.*
