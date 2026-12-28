# Air Ecosystem Map

All Air projects live under `/home/nickopgs/Projects/Air`:

| Area | Path | Purpose |
|---|---|---|
| **Compiler (self-hosted)** | `compiler/air.air` | Self-hosted Air compiler (`air`) |
| **Bootstrap (zero-Blood)** | `bootstrap/air_stage0.ll.gz`, `bootstrap/build.sh` | 50.4 KB LLVM IR seed + fixed-point builder (`build/bin/air_stage1`) |
| **Bootstrap (Blood ref.)** | `bootstrap/*.blood` | Readable reference compiler (`build/bin/bootstrap`) with `lld`, `musttail`, affine LCG, VM, and tests |
| **Shared Libraries** | `lib/` | Reusable `.airs` and C helper modules |
| **Web DSL** | `airweb/` | `.airweb` single-file HTML/CSS/JS compiler |
| **Tools** | `tools/` | `air_wasm.air`, `air_asm`, `airverything` (`airv`), `air-pressure`, `psi`, `air-browser`, `observer`, `improve` |
| **Apps** | `apps/` | `air_ocr`, `airtube-music`, `pdf_renamer`, `voucher_finder` |
| **External Air rewrites** | `~/Projects/PDF-Renamer/air/` | Separate copy of `pdf_renamer` Air modules + `air_ocr_page.{airs,air}` (also `ui_core.wasm`) |
| **Desktop entry** | `~/.local/share/applications/airtube-music.desktop` | Launcher entry for `build/apps/airtube-music` |
| **Build Output** | `build/bin/`, `build/apps/` | Canonical output directories for tools and apps |

## Managing & Updating Everything

```sh
# Show status, sizes, and ~/.local/bin links
./scripts/ecosystem.sh status

# Rebuild all core tools into build/bin/ (uses build/bin/bootstrap by default)
./scripts/ecosystem.sh build

# Rebuild with the zero-Blood Air bootstrap instead
AIR_CC=build/bin/air_stage1 ./scripts/ecosystem.sh build

# Rebuild + update ~/.local/bin symlinks + print status
./scripts/ecosystem.sh update
```

Top-level compatibility symlinks in `~/Projects/` (`air-browser`, `air-pressure`, `psi`) all point back into `Air/tools/`.
