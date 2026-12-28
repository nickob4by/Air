# Voucher Finder — Air v0.6 Rewrite Benchmark

- **Air binary:** `vf.exe` (**150.5 KB** — 100% standalone native x86-64, zero Python/Rust runtime)
- **Air source:** `vf.air` (**107.0 KB**, 92 functions)
- **Original Rust DLL:** `voucher_engine.dll` (**1606.6 KB**, **10.7× larger**, folder scanner only)
- **Dataset:** 56,257 real Voucher Finder entries (`.json.gz` 2.01 MB → `.vfidx` 14.28 MB)

| Workload | **Air `vf.exe` (ms)** | Python `core.py` (ms) | Rust DLL (ms) | **Speedup vs Py** | Notes |
| :--- | ---: | ---: | ---: | ---: | :--- |
| `index_load (56K)` | **25.70** | 320.65 | — | **12.48×** | Air .vfidx vs Py .json.gz |
| `cache_migrate_gz (56K)` | **134.57** | 320.65 | — | **2.38×** | both read .json.gz |
| `search_plain (56K)` | **5.75** | 10.70 | — | **1.86×** | punct-insensitive |
| `search_miss (56K)` | **6.49** | 11.43 | — | **1.76×** | full 56K scan, 0 hits |
| `search_structured (56K)` | **0.60** | 164.81 | — | **276.53×** | py=1 air=1 |
| `search_regex (56K)` | **39.00** | 53.25 | — | **1.37×** | matches=5139 (py=5139) |
| `batch_search (50 toks)` | **335.98** | 692.92 | — | **2.06×** | hits air=48 py=48 |
| `suggest_fuzzy (56K)` | **15.23** | 62.25 | — | **4.09×** | edit_distance<=2 |
| `norm_path (56K paths)` | **1.28** | 155.37 | — | **121.22×** | alnum lowercase |
| `extract_pdf_flate (20 IDs)` | **0.05** | 0.85 | — | **16.02×** | ids=20 (py=20) |
| `content_search (50 files)` | **57.83** | 23.70 | — | **0.41×** | hits air=20 py=20 |
| `folder_scan (2,000 files)` | **11.40** | 16.92 | 18.09 | **1.48×** | Win32 UTF-8 vs os.scandir vs Rayon |
| `zip_store (10 files)` | **13.05** | 11.98 | — | **0.92×** | pure-Air 256-LUT CRC32 + STORE |
