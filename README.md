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

Full report & runner: [bench/results.md](bench/results.md), [bench/run_bench.ps1](bench/run_bench.ps1). Clean 7-trial interleaved medians; all outputs cross-checked identical.

| Workload | Air `.air` (B) | **Air (ms / Exe)** | **C Clang `-O3` (ms)** | **Rust `-O` strip (ms / Exe)** | Winner |
| :--- | ---: | ---: | ---: | ---: | :--- |
| `xxh64(128 MB)` | 2,721 | **88.59** *(12.0 KB)* | 91.58 *(11.5 KB)* | — | **Air** (`+3.4%` vs C) |
| `sum_mod(200,000,000)` | **87** | **147.96** *(11.5 KB)* | 148.40 *(11.5 KB)* | 152.18 *(884.5 KB)* | **Air** (#1 overall) |
| `sieve(10,000,000)` | **225** | 83.52 *(10.5 KB)* | 107.20 *(10.5 KB)* | **75.59** *(883.5 KB)* | **Rust** (Air **+28% vs C**) |
| `collatz(2,000,000)` | **186** | 247.29 *(10.5 KB)* | **237.14** *(10.5 KB)* | 244.52 *(883.5 KB)* | **C** *(within 4%)* |
| `fib(40)` | **77** | 313.12 *(10.5 KB)* | 260.40 *(10.5 KB)* | **254.97** *(883.5 KB)* | **Rust** |
| `hello world` | 49 | **24.07** *(10.0 KB / 1.5 KB `--fast`)* | — | 26.72 *(882.5 KB)* | **Air** |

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
