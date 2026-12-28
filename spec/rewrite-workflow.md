# Air Direct Rewrite Workflow (Zero-Python-Detour)

Use this workflow whenever rewriting programs or hot paths to Air on Linux. **Never write an intermediate Python script to generate `.air`** unless the source itself is Python being differentially verified or you are patching a single existing `.air` binary literal.

## Installed Tools (on `PATH` via `~/.local/bin`)
- `air` — self-hosted Linux x86-64 ELF compiler ([compiler/air.air](file:///home/nickopgs/Projects/Air/compiler/air.air))
- `air_wasm` — zero-Clang `.air` → `.wasm` + `.mjs`/`.d.ts` compiler ([air_wasm.air](file:///home/nickopgs/Projects/Air/air_wasm.air))
- `airv` — native `.air` rewriter, scanner, verifier, and benchmarker ([airverything/airverything.air](file:///home/nickopgs/Projects/Air/airverything/airverything.air))

## Fast Path (Always Follow This Order)

1. **Scan first (`<50 ms`):**
   ```bash
   airv scan <file_or_dir>
   ```
2. **For `AUTO` files** (pure loops / numeric kernels in `.py`, `.js`, `.ts`, `.c`):
   Rewrite, verify identical stdout, and benchmark in **one native command** (~60 ms total build):
   ```bash
   airv rewrite <src> -o <out> --air <out.air> --args "<args>" --verify --bench
   # Or direct to WebAssembly (zero Clang):
   airv rewrite <src> --wasm -o <out.wasm>
   ```
3. **For `AI-ASSIST` files** (parsers, I/O, structs, hash maps, regex, TCP):
   - Emit `.air` **directly** in one pass using [spec/agent.md](file:///home/nickopgs/Projects/Air/spec/agent.md) — no Python AST/emitter wrapper.
   - Reuse existing modules in [lib/](file:///home/nickopgs/Projects/Air/lib) (`buf.air`, `map.air`, `crc32.air`, `xxh64.air`, `json_scan.air`) via multi-file merge:
     ```bash
     air build main.air lib/map.air -o <out>
     ```
   - Validate before invoking Clang:
     ```bash
     air check <out.air>                      # ~ms, exact E0x@offset
     air build <out.air> -o <out> --guard     # dev: traps overflow/div0/null/UAF/bounds
     airv verify <src> <out> --args "<args>" --bench
     air build <out.air> -o <out>             # prod: zero guard overhead
     ```

## Speed Checklist for Emitted `.air`
- `!a`/`!s`/`!m`/`!d` (`nsw`/`nuw`/`fast`) on non-wrapping math.
- `T+` on hot loop back-edges, `T-` on rare exits/errors (omit on ~50/50 branches).
- Keep helper functions free of `l`/`g`/`w`/`p`/`Y` so Air emits `memory(none) nofree nosync`.
- Hoist invariants to `b0`; pass non-overlapping buffers with `P` (`noalias ptr`).
- Use `Q` (branchless select) for tiny conditionals; `Y11` (`calloc`) instead of zero-init loops; `Y28`–`Y37` for AVX2/SIMD128.
- Prefer iterative block-arg loops over recursion.
