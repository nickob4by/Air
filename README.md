<p align="center">
  <img src="docs/images/air.webp" alt="Air — illustrated streamlines flowing around a lime-green cube" width="100%">
</p>

<p align="center">
  <strong>A compact language for native code and WebAssembly</strong>
</p>

<p align="center">
  <a href="#try-air">Quick start</a> ·
  <a href="spec/agent.md">Language reference</a> ·
  <a href="#air-web">Air Web</a> ·
  <a href="#airverything">Airverything</a> ·
  <a href="docs/build.md">Build guide</a>
</p>

Air is a typed intermediate language designed for code generation. Its [self-hosted compiler](compiler/air.air) takes the same compact source you can write by hand, generate with an agent, or assemble from named instructions. It emits LLVM IR for native builds. A separate [WebAssembly compiler](tools/air_wasm.air) writes Wasm directly.

Here’s a complete Air function that returns **three times its first argument plus its second**.

```text
A1Fiii:Bii:ki3;m0,2;a3,1;R4
```

The two arguments are values `0` and `1`. The constant `ki3` becomes value `2`. The multiply and add produce values `3` and `4`, and `R4` returns the result. For larger programs, [the assembler](tools/air_asm/) lets you use named variables, labels, `const` definitions, `include` directives (with cycle detection), line-numbered errors, and comments.

## Try Air

From the repository root on Linux x86-64, use an installed `air` and Clang to run [Hello World](examples/hello.air).

```sh
mkdir -p build/bin
air check examples/hello.air
air build examples/hello.air -o build/bin/hello
./build/bin/hello
```

**Starting from source?** Follow the [Blood bootstrap instructions](docs/build.md#from-a-fresh-checkout) or the [Windows guide](docs/windows.md). You can also try [Air Web](#air-web) with Node alone.

### Pure-Air Native Capabilities (Bootstrap Compiler)

The [Blood bootstrap compiler](bootstrap/) (`build/bin/bootstrap`) supports building standalone, zero-dependency Linux desktop and document tools in pure Air:

- **Indirect calls & dispatch tables:** `h<fn>` (function pointer ref) and `I<ret><fp>(<args>)` (indirect call, including `v` void returns).
- **Unified intrinsic table:** `Y57` (`tcp_connect`) and `Y65` (`v8f32_splat`) with strict verifier arity/type checks (resolving the prior `Y57` mismatch).
- **Math & binary formats:** Pure `libm` intrinsics `Y70`–`Y79` (`floor`, `ceil`, `round`, `sin`, `cos`, `atan2`, `pow`, `exp`, `log`, `fabs`) and unaligned 16-bit LE load/store `Y80`–`Y81`.
- **Pure-Air Wayland / POSIX OS ops:** `Y82`–`Y90` (`unix_connect`, `unix_sendmsg`/`recvmsg` with `SCM_RIGHTS`, `memfd_create`, `ftruncate`, `mmap_fd`, `munmap`, `poll_fds`, `fd_close`).
- **Optimizer & linker upgrades:** Links with `-fuse-ld=lld` (~3× smaller binaries, **4.7–5.8 KB** vs 14.1 KB), emits guaranteed `musttail call` for exact-signature tail calls, and lowers affine LCG loops to O(log N) binary exponentiation when `!guard` (17.5× faster at 50M steps, 149× faster at 500M steps).

See [spec/agent.md](spec/agent.md) and the [pure-Air foundations design](docs/superpowers/specs/2026-12-29-pure-air-foundations-design.md) for details.

### How the pieces fit together

```mermaid
flowchart LR
    S["Named source · .airs"] --> ASM["air_asm"]
    ASM --> A["Air · .air"]
    A --> N["air + Clang"]
    N --> B["Native executable"]
    A --> W["air_wasm"]
    W --> M["WebAssembly"]
    P["Page · .airweb"] --> C["Air Web"]
    C --> H["HTML + CSS + JS"]
    M -. optional module .-> H
    style A fill:#beff77,color:#0b1421,stroke:#649d35
    style P fill:#9eeae7,color:#0b1421,stroke:#3c9692
```

## Air Web

Write a responsive page, interactions, and motion in a single `.airweb` file. The [alpha compiler](airweb/README.md) produces standalone HTML. The screenshots below show two examples running in Chrome.

| [Orbit Lab](airweb/examples/studio.airweb) | [Courtside](airweb/score.airweb) |
| :---: | :---: |
| [![Orbit Lab with a rotating grid of 24 green WebGL cubes and three recorded samples](docs/images/studio.png)](airweb/examples/studio.airweb) | [![Courtside scoreboard with Home leading Away 12 to 9](docs/images/score.png)](airweb/score.airweb) |
| Instanced 3D geometry, responsive cards, and motion | Independent counters and reset controls |

Build Orbit Lab with Node.js 26, then open `build/studio.html` in your browser. Drag across the cubes to rotate them.

```sh
mkdir -p build
./airweb/airweb build airweb/examples/studio.airweb build/studio.html
```

For a smaller example, try a counter with a responsive heading and a button animation.

```text
@count=0
main grid gap16
  h1 size:64 sm:36 Samples
  out {count}
  btn Record -> count++
    tap pulse 220ms
```

[More examples](airweb/examples/) · [Motion and graphics](airweb/README.md#graphics) · [Measurements and tradeoffs](airweb/BENCHMARKS.md)

## Airverything

[Airverything](tools/airverything/README.md) brings existing work into Air. Run `make tools` with Air installed, then add `build/bin` to your path.

```sh
export PATH="$PWD/build/bin:$PATH"
airv scan bench
```

| Starting point | Command | Result |
| --- | --- | --- |
| Python, JavaScript, TypeScript, or C | `airv scan src` | Identify functions eligible for automatic or assisted rewrites |
| Compiled arithmetic | `airv lift math.wasm --function calc -o calc.air` | Recover a supported integer function as checked Air source |
| A static website export | `airv site dist -o project` | Create editable Air Web pages and preserve local assets |

The compiled importer handles selected straight-line integer functions from Wasm, LLVM bitcode, and named x86-64 ELF symbols. The website importer preserves CSS and JavaScript and checks every page for a byte-for-byte round trip. See [formats, limits, and rebuild commands](tools/airverything/README.md).

## Explore the repository

| Area | What's inside |
| --- | --- |
| [Compiler](compiler/) · [Bootstrap](bootstrap/) | Self-hosted compiler, Blood implementation, verifier, and VM |
| [Specification](spec/) · [Examples](examples/) | Instruction encoding, error codes, and sample programs |
| [Library](lib/) | Buffers, maps, JSON scanning, checksums, hashing, software canvas (`canvas.airs`), 5×7 bitmap font (`font8.airs`), and RFC 1951 DEFLATE/INFLATE (`inflate.airs`) |
| [Tools](tools/) | Assembler, Wasm backend, Airverything, browser engine, air-pressure, and psi |
| [Applications](apps/) | OCR, PDF Renamer, and Voucher Finder |
| [Benchmarks](bench/) | Source programs, runners, and [native results](bench/results.md) |

## Verify a build

[Air Observer](tools/observer/README.md) compares both compilers, logs local checks and generates improvement reports. Run `make observe` for a single assessment.

```sh
make check          # Core source checks and Air Web tests
make smoke          # Native Hello World, Wasm Fibonacci, and Orbit Lab
make test-imports   # Compiled functions and website round trips
make audit-apps     # Application checks with the Blood bootstrap compiler
```

See the [build guide](docs/build.md) for dependencies, compiler differences, and optional targets.
