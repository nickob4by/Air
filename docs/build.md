# Build and test Air

Run Make from the repository root. The Linux route requires x86-64, Bash, GNU Make, Clang and Blood. Node 26 was used for Air Web tests and the WebAssembly smoke test. Neither the bootstrap nor the tool builds replace installed binaries.

## From a fresh checkout

```sh
make bootstrap-linux
make tools assembler AIR=build/bin/air
export PATH="$PWD/build/bin:$PATH"
make check smoke
```

With a working Air toolchain already on PATH, run `make check smoke` directly. Override the executables with `AIR`, `WASM`, `BLOOD` and `NODE` as needed. See [the Windows guide](windows.md) for the original PowerShell commands.

| Target | Result |
| --- | --- |
| `make bootstrap-linux` | Builds the Blood compiler, compiles compiler/air.air and checks a sample |
| `make tools` | Builds air_wasm, airv, air-pressure and psi |
| `make test-imports` | Tests compiled arithmetic and website conversions with Clang, wasm-ld and LLVM utilities |
| `make browser` | Checks, builds and runs the local browser fixture with a Y57-capable compiler |
| `make assembler` | Builds air_asm |
| `make check` | Checks core, library, example, benchmark and tool sources, then runs Air Web unit tests |
| `make smoke` | Runs native Hello World, checks Wasm Fibonacci and generates the studio demo |
| `make web` | Writes build/studio.html |
| `make audit-apps` | Builds the bootstrap verifier if needed and checks all application sources |
| `make apps` | Compiles the verified sources into build/apps, preserving project directories |

The browser engine uses the Y57 network intrinsic. The local working compiler supports it. The compiler at revision edf9417 does not, so the browser target is separate. Use `make browser AIR=/path/to/air` with a compatible build.

Application code uses the Blood bootstrap dialect. In that dialect Y41 returns a directory pointer, V is a vector of eight floats, and Y57 splats a float. The Linux self-hosted browser build uses Y57 for networking. Keep these compilers separate. Override APP_AIR only with a compatible executable. To reproduce the self-hosted compatibility check, run `make audit-apps APP_AIR=air`. Neither app target launches services or processes user data. See [applications](../apps/README.md).

## Paths and generated files

- Keep the core compiler, library, examples, benchmark sources and language specifications at their established paths. Add new command-line projects under tools and application projects under apps.
- Air Web has its own [language guide](../airweb/README.md), fixtures and tests. Keep its sources and reference measurements together.
- Keep new local outputs under the ignored build directory. Existing installed binaries at the root and in individual projects remain in place because local tools use those paths.
- The Linux checkout has relative links from air_ocr and pdf_renamer to their directories under apps. Existing PDF helpers depend on these names.
- The local sibling paths ../air-browser, ../air-pressure and ../psi now link to the corresponding tools directories. These sibling links are outside Git. A fresh checkout does not install hooks, the Chrome gateway, OCR models or user-specific paths. Review local tool paths before using those integrations on another machine.
- The former air_wasm.air, airverything/ and air_asm/ sources now live under tools. The command names on PATH are unchanged. The earlier air_boot binary is preserved in build/bin. Root-level LLVM intermediates moved to build/ir.
