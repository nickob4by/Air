# Air

An ultra-light, human-opaque, AI-native programming language — **self-hosted in `.air`**, compiled to tiny native Windows x86-64 binaries via LLVM IR + Clang `-O3` (plus an optional zero-Clang direct x86-64 `--fast` backend in `bootstrap/`).

- **Zero names, zero comments, zero whitespace** outside raw `ks` byte strings.
- **Self-hosted compiler:** [compiler/air.air](compiler/air.air) (**46.2 KB**) compiles itself to a verified fixed point (`air2.ll == air3.ll`) → **`air.exe` (80.5 KB)** with full CFG dominator bitsets, type/arity checks, and fixed-point `memory(none)` purity inference.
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

Full report & runner: [bench/results.md](bench/results.md), [bench/run_bench.ps1](bench/run_bench.ps1). Median of 5 runs; all outputs cross-checked identical.

### Heavy CPU (`collatz(2M)`, `sum_mod(200M)`, `fib(40)`)

| Kernel | Air v0.2 (ms / Exe) | C Clang `-O3` (ms) | Rust `-O` (ms / Exe) | Blood (ms) |
| :--- | ---: | ---: | ---: | ---: |
| `collatz(2,000,000)` | **233.61** *(10.5 KB)* | 234.85 | 242.92 *(5.07 MB)* | 690.96 |
| `sum_mod(200,000,000)` | 146.02 *(~10.5 KB)* | **142.95** | 145.34 *(5.07 MB)* | 201.42 |
| `fib(40)` | 311.35 *(10.5 KB)* | **255.46** | 260.82 *(5.07 MB)* | 409.02 |

### Memory & Hello World

| Program | Air `.air` (B) | Air Exe | Air (ms) | C (ms) | Rust strip (ms / Exe) | Node v26 | Python 3.12 |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `hello world` | 49 | **10.0 KB** *(1.5 KB `--fast`)* | **24.07** | — | 26.72 *(882.5 KB)* | — | — |
| `sieve(10,000,000)` | **279** | **10.5 KB** | 85.66 | 77.35 | **76.60** *(883.5 KB)* | 147.21 | 1,587.52 |

## Repository Layout

```text
compiler/
  air.air         Self-hosted Air compiler (46.2 KB, pure .air)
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

Note: `.exe` binaries are gitignored. Either build `air.exe` from `bootstrap/` above or attach the prebuilt 80.5 KB `air.exe` as a GitHub Release asset.
