# Air tools

| Command | Source | Purpose |
| --- | --- | --- |
| `air_asm` | [Blood package](air_asm/) | Assemble readable .airs files into .air |
| `air_wasm` | [air_wasm.air](air_wasm.air) | Emit browser and Node WebAssembly modules |
| `airv` | [Airverything](airverything/README.md) | Rewrite source, lift compiled functions, import websites and benchmark programs |
| `air-browser` | [Engine](air-browser/) | Browser engine, fixtures and comparison scripts |
| `air-pressure` | [Source](air-pressure/) | Parallel shell checks and digests |
| `psi` | [Source and integration scripts](psi/) | Condensed command output |

From the repository root, `make tools` builds the core Air tools into build/bin without replacing installed commands. Use `make browser` with a Y57-capable compiler for the browser engine. The assembler needs Blood. See the [build guide](../docs/build.md).

The browser engine is separate from the locally installed Chrome gateway. Browser benchmarks expect a Blood browser installation. The live benchmark also requires a local sites list and makes external requests. Generated results and large fixtures stay local. No installer, browser benchmark or hook runs during the default checks.
