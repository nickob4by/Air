# Air UI Library

Zero-dependency, offline design system distilled from **Radix Colors**, **Open Props**, **shadcn/ui**, **Tremor**, and **Tabler Icons** — tiny and reusable across both Air Web (`.airweb`) and native Air 2D Canvas (`.airs`).

| File | Target | Size | Contents |
| :--- | :--- | ---: | :--- |
| `airweb/ui/air-ui.css` | Air Web (`.airweb`) | ~5.3 KB raw (~1.5 KB gzip) | Light/dark Radix Slate + semantic status tokens, Open Props scale, shadcn/ui cards/buttons/inputs, Tremor KPI cards & bars, Tabler-style dense table |
| `airweb/ui/air-icons.mjs` | Air Web (`.airweb`) | ~1.5 KB | 12 crisp 24px inline SVG stroke icons (zero network) |
| `lib/air_ui_theme.airs` | Air 2D Canvas (`.airs`) | ~4.6 KB | Exact same light/dark palette as Win32 BGR `COLORREF` (`^aui_color`, `^aui_card`, `^aui_bar`) |
| `lib/air_canvas.airs` | Air 2D Canvas (`.airs`) | ~1.4 KB | Core canvas helpers (`^cv_rect`, `^cv_text`, `^cv_card`, `^cv_pill`) |

## Usage

### Air Web
Inline `air-ui.css` into any `.airweb` document and use semantic classes:
- Layout: `.ui-wrap`, `.ui-row`, `.ui-grid`, `.ui-grid-4`, `.ui-grid-2`, `.ui-card`
- Metrics: `.ui-kpi`, `.ui-kpi-label`, `.ui-kpi-value`, `.ui-bar-track`, `.ui-bar-fill`
- Controls: `.ui-btn`, `.ui-btn-primary`, `.ui-btn-ghost`, `.ui-input`, `.ui-select`
- Status pills: `.ui-badge`, `.ui-badge-pending`, `.ui-badge-received`, `.ui-badge-scanned`, `.ui-badge-filed`, `.ui-badge-error`
- Table: `.ui-table-wrap`, `.ui-table`, `.ui-mono`, `.ui-muted`
- Theme toggle: set `data-theme="dark"` on `<html>`

### Air 2D Canvas
Include `lib/air_canvas.airs` and `lib/air_ui_theme.airs`:
- `c^aui_color(dark, slot)` — slots `0..15` (`0=bg`, `1=surface`, `2=surface_2`, `3=border`, `4=text`, `5=muted`, `6..15=status fg/bg`)
- `x^aui_card(hw, dark, x, y, w, h)` — hairline-bordered rounded card
- `x^aui_bar(hw, dark, x, y, w, h, val, maxv)` — Tremor-style rounded progress/bar chart track
