"""Head-to-head benchmark: Air v0.6 (vf.exe) vs Python (backend/core.py) vs Rust (voucher_engine.dll).

Runs clean multi-trial median timings on:
  - The real 56,257-entry Voucher Finder cache (aggregate counts only; zero private paths printed)
  - A generated 2,000-file / 80-dir filesystem tree for folder scanning (Air vs Python vs Rust DLL)
  - FlateDecode PDF extraction, content search, ZIP creation, and WebSocket handshake verification
"""

from __future__ import annotations
import base64, gzip, hashlib, io, json, os, random, re, shutil, socket, statistics, subprocess, sys, time, zipfile, zlib

VF_EXE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "vf.exe")
VF_PY_DIR = r"D:\Voucher Finder"
sys.path.insert(0, VF_PY_DIR)
from backend import core as py_core
from backend import rust_scanner as py_rust

WORK = r"C:\Users\dscaduada\.gemini\antigravity\brain\1aeb8925-59a5-420c-b39d-dca121ed299e\scratch\vf_bench"


def median_ms(fn, warmup=1, trials=7):
    for _ in range(warmup):
        fn()
    times = []
    out = None
    for _ in range(trials):
        t0 = time.perf_counter()
        out = fn()
        times.append((time.perf_counter() - t0) * 1000.0)
    return statistics.median(times), out


def parse_kv(text: str) -> dict[str, dict[str, int]]:
    res = {}
    for line in text.strip().splitlines():
        if ",us=" in line:
            left, right = line.split(",us=")
            k, v = left.split("=")
            res[k] = {"val": int(v), "us": int(right)}
    return res


def setup_workspace():
    if os.path.exists(WORK):
        shutil.rmtree(WORK)
    os.makedirs(WORK, exist_ok=True)

    # 1. Real 56K cache
    gz_files = [f for f in os.listdir(os.path.join(VF_PY_DIR, ".fsearch_cache")) if f.endswith(".json.gz")]
    gz_path = os.path.join(VF_PY_DIR, ".fsearch_cache", gz_files[0])
    vfidx_path = os.path.join(WORK, "real.vfidx")

    # Convert .json.gz -> .vfidx using pure Air!
    t0 = time.perf_counter()
    r = subprocess.run([VF_EXE, "loadgz", gz_path, vfidx_path], capture_output=True, text=True, check=True)
    air_loadgz_ms = (time.perf_counter() - t0) * 1000.0
    m = re.search(r"loaded_gz=(\d+)\s+elapsed_us=(\d+)", r.stdout)
    air_loadgz_cnt = int(m.group(1))
    air_loadgz_internal_ms = int(m.group(2)) / 1000.0

    # Load Python index
    def py_load_gz():
        with gzip.open(gz_path, "rt", encoding="utf-8") as f:
            d = json.load(f)
        return py_core.files_from_cache("root", d["files_by_dir"], copy=False)

    py_loadgz_ms, py_files = median_ms(py_load_gz, warmup=0, trials=3)

    # Pick 50 real tokens (25 hits + 25 misses) from the dataset without printing them
    sample_digits = []
    for e in py_files:
        ds = "".join(c for c in e.get("name", "") if c.isdigit())
        if len(ds) >= 6:
            sample_digits.append(ds[:8])
        if len(sample_digits) >= 500:
            break
    rng = random.Random(42)
    hits_toks = rng.sample(list(dict.fromkeys(sample_digits)), min(25, len(set(sample_digits))))
    miss_toks = [f"9988{i:04d}" for i in range(25)]
    tokens = hits_toks + miss_toks
    tokens_path = os.path.join(WORK, "tokens.txt")
    open(tokens_path, "w", encoding="utf-8").write("\n".join(tokens) + "\n")

    # Paths dump for norm_path benchmark
    paths_path = os.path.join(WORK, "paths.txt")
    all_paths = [e.get("path", "") for e in py_files]
    open(paths_path, "w", encoding="utf-8").write("\n".join(all_paths) + "\n")

    # Sample FlateDecode PDF with 20 voucher IDs
    pdf_txt = " ".join(f"CV-{2025}-{1000+i:04d}" for i in range(20)).encode()
    pdf_path = os.path.join(WORK, "sample_flate.pdf")
    open(pdf_path, "wb").write(b"%PDF-1.4\n<< /Filter /FlateDecode >>\nstream\r\n" + zlib.compress(pdf_txt) + b"\r\nendstream\n")

    # Content search tree: 50 files (40 text, 10 binary, 20 contain "voucher")
    cdir = os.path.join(WORK, "content_files")
    os.makedirs(cdir, exist_ok=True)
    clist = []
    for i in range(50):
        fp = os.path.join(cdir, f"doc_{i:03d}.{'bin' if i >= 40 else 'txt'}")
        if i >= 40:
            open(fp, "wb").write(b"\x00" * 16 + b"voucher" + b"x" * 8192)
        else:
            word = b"VOUCHER" if i % 2 == 0 else b"invoice"
            open(fp, "wb").write((b"line data " + word + b" 2025-1234\n") * 500)
        clist.append(fp)
    clist_path = os.path.join(WORK, "clist.txt")
    open(clist_path, "w", encoding="utf-8").write("\n".join(clist) + "\n")

    # Folder scan tree: 80 subdirs x 25 files = 2,000 files
    sdir = os.path.join(WORK, "scan_tree")
    for d in range(80):
        sub = os.path.join(sdir, f"CV_2025_{d:02d}")
        os.makedirs(sub, exist_ok=True)
        for k in range(25):
            open(os.path.join(sub, f"2025-{d:02d}{k:02d}.pdf"), "wb").write(b"x" * 128)

    return {
        "gz_path": gz_path,
        "vfidx_path": vfidx_path,
        "py_files": py_files,
        "all_paths": all_paths,
        "tokens": tokens,
        "tokens_path": tokens_path,
        "paths_path": paths_path,
        "pdf_path": pdf_path,
        "pdf_txt": pdf_txt,
        "clist": clist,
        "clist_path": clist_path,
        "sdir": sdir,
        "air_loadgz_internal_ms": air_loadgz_internal_ms,
        "air_loadgz_cnt": air_loadgz_cnt,
        "py_loadgz_ms": py_loadgz_ms,
        "miss_query": "99998888",
        "suggest_query": "20252329",
    }


def verify_ws():
    cache_d = os.path.join(WORK, "ws_cache")
    os.makedirs(cache_d, exist_ok=True)
    srv = subprocess.Popen(
        [VF_EXE, "serve", os.path.join(VF_PY_DIR, "web"), cache_d, os.path.join(VF_PY_DIR, "voucher_icon.ico"), "18769"],
        stdout=subprocess.PIPE, stderr=subprocess.PIPE,
    )
    time.sleep(0.4)
    try:
        s = socket.create_connection(("127.0.0.1", 18769), timeout=3)
        wk = base64.b64encode(os.urandom(16)).decode()
        want = base64.b64encode(hashlib.sha1((wk + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode()).digest()).decode()
        s.sendall(f"GET /ws HTTP/1.1\r\nHost: 127.0.0.1:18769\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: {wk}\r\nSec-WebSocket-Version: 13\r\n\r\n".encode())
        buf = b""
        s.settimeout(1.0)
        for _ in range(3):
            try:
                chunk = s.recv(4096)
                if not chunk:
                    break
                buf += chunk
                if b'"type":"init"' in buf:
                    break
            except socket.timeout:
                break
        s.close()
        return (b"101 Switching Protocols" in buf) and (want.encode() in buf) and (b'"type":"init"' in buf)
    finally:
        srv.terminate()
        srv.wait(timeout=3)


def main():
    ctx = setup_workspace()
    py_files = ctx["py_files"]
    n_entries = len(py_files)
    print(f"Dataset: {n_entries:,} entries | .json.gz={os.path.getsize(ctx['gz_path'])/1048576:.2f} MB | .vfidx={os.path.getsize(ctx['vfidx_path'])/1048576:.2f} MB")
    print(f"WebSocket /ws handshake + init frame: {'PASS' if verify_ws() else 'FAIL'}")

    rows = []

    def add_row(name, air_ms, py_ms, rust_ms=None, note=""):
        sp = py_ms / air_ms if air_ms > 0 else 0
        rows.append((name, air_ms, py_ms, rust_ms, sp, note))

    # 1. Index load (Air .vfidx binary vs Python .json.gz)
    air_load_vals = []
    air_b_res = None
    for _ in range(7):
        r = subprocess.run([VF_EXE, "bench", ctx["vfidx_path"], ctx["tokens_path"], ctx["pdf_path"], ctx["clist_path"]], capture_output=True, text=True, check=True)
        kv = parse_kv(r.stdout)
        air_b_res = kv
        air_load_vals.append(kv)

    def med_air(k):
        return statistics.median(d[k]["us"] for d in air_load_vals) / 1000.0

    add_row("index_load (56K)", med_air("load"), ctx["py_loadgz_ms"], note="Air .vfidx vs Py .json.gz")
    add_row("cache_migrate_gz (56K)", ctx["air_loadgz_internal_ms"], ctx["py_loadgz_ms"], note="both read .json.gz")

    # 2. Search plain (23080181 — 10x in Air)
    py_plain_ms, _ = median_ms(lambda: py_core.search_index(py_files, "23080181"), warmup=1, trials=7)
    add_row("search_plain (56K)", med_air("search_plain_10x") / 10.0, py_plain_ms, note="punct-insensitive")

    # 3. Search miss (worst-case full scan — 10x in Air)
    py_miss_ms, py_miss = median_ms(lambda: py_core.search_index(py_files, ctx["miss_query"]), warmup=1, trials=7)
    add_row("search_miss (56K)", med_air("search_miss_10x") / 10.0, py_miss_ms, note="full 56K scan, 0 hits")

    # 4. Structured query
    sq = "cv: ext:pdf size:>100k after:2025-01 2025"
    py_struct_ms, py_struct = median_ms(lambda: py_core.search_index(py_files, sq), warmup=1, trials=7)
    add_row("search_structured (56K)", med_air("search_struct"), py_struct_ms, note=f"py={len(py_struct[0])} air={air_b_res['search_struct']['val']}")

    # 5. Regex search
    rq = r"cv.*2025"
    py_re_ms, py_re = median_ms(lambda: py_core.search_index(py_files, rq, regex=True), warmup=1, trials=5)
    air_re_vals = []
    air_re_cnt = 0
    for _ in range(5):
        rr = subprocess.run([VF_EXE, "search", ctx["vfidx_path"], rq, "all", "1"], capture_output=True, text=True, check=True)
        mm = re.search(r"matches=(\d+)\s+elapsed_us=(\d+)", rr.stdout)
        air_re_cnt = int(mm.group(1))
        air_re_vals.append(int(mm.group(2)) / 1000.0)
    add_row("search_regex (56K)", statistics.median(air_re_vals), py_re_ms, note=f"matches={air_re_cnt} (py={len(py_re[0])})")

    # 6. Batch search (50 tokens)
    def py_batch():
        hits = 0
        for t in ctx["tokens"]:
            found, _ = py_core.search_index(py_files, t)
            hits += len(found)
        return hits
    py_batch_ms, py_bh = median_ms(py_batch, warmup=0, trials=3)
    add_row("batch_search (50 toks)", med_air("batch"), py_batch_ms, note=f"hits air={air_b_res['batch']['val']} py={py_bh}")

    # 7. Suggest (Levenshtein <= 2)
    py_sug_ms, py_sug = median_ms(lambda: py_core.suggest_terms(ctx["suggest_query"], py_files, limit=5), warmup=1, trials=5)
    add_row("suggest_fuzzy (56K)", med_air("suggest"), py_sug_ms, note="edit_distance<=2")

    # 8. norm_path batch (56K paths, 3x)
    air_norm_vals = []
    for _ in range(5):
        rr = subprocess.run([VF_EXE, "norm", ctx["paths_path"], "3"], capture_output=True, text=True, check=True)
        mm = re.search(r"elapsed_us=(\d+)", rr.stdout)
        air_norm_vals.append(int(mm.group(1)) / 3000.0)
    py_norm_ms, _ = median_ms(lambda: [py_core.norm_path(p) for p in ctx["all_paths"]], warmup=1, trials=5)
    add_row("norm_path (56K paths)", statistics.median(air_norm_vals), py_norm_ms, note="alnum lowercase")

    # 9. Extract PDF voucher IDs (FlateDecode)
    pdf_re = re.compile(r"\b(?:\d{8}|\d{4}[-/_ ]\d{4})\b")
    def py_extract():
        raw = open(ctx["pdf_path"], "rb").read()
        s = raw.find(b"stream\r\n") + 8
        e = raw.find(b"\r\nendstream", s)
        txt = zlib.decompress(raw[s:e]).decode("latin1")
        return sorted(set("".join(c for c in m if c.isdigit()) for m in pdf_re.findall(txt)))
    py_ext_ms, py_ext = median_ms(py_extract, warmup=1, trials=7)
    add_row("extract_pdf_flate (20 IDs)", med_air("extract_pdf"), py_ext_ms, note=f"ids={air_b_res['extract_pdf']['val']} (py={len(py_ext)})")

    # 10. Content search (50 files, binary-aware)
    c_entries = [{"path": p, "is_dir": False} for p in ctx["clist"]]
    py_cnt_ms, py_cnt = median_ms(lambda: py_core.content_search(c_entries, "voucher"), warmup=1, trials=5)
    add_row("content_search (50 files)", med_air("content"), py_cnt_ms, note=f"hits air={air_b_res['content']['val']} py={len(py_cnt[0])}")

    # 11. Folder scan (2,000 files / 80 dirs): Air vs Python vs Rust DLL!
    air_scan_vals = []
    for _ in range(5):
        rr = subprocess.run([VF_EXE, "scan", ctx["sdir"]], capture_output=True, text=True, check=True)
        mm = re.search(r"entries=(\d+).*elapsed_us=(\d+)", rr.stdout)
        air_scan_vals.append(int(mm.group(2)) / 1000.0)
    # Python pure fallback (bypass Rust DLL)
    def py_scan_only():
        dirs = [ctx["sdir"]]
        out = []
        while dirs:
            d = dirs.pop()
            with os.scandir(d) as it:
                for e in it:
                    isd = e.is_dir(follow_symlinks=False)
                    if isd: dirs.append(e.path)
                    st = e.stat(follow_symlinks=False)
                    out.append((e.name, e.path, e.path.lower(), py_core.norm_path(e.path), 0 if isd else st.st_size, st.st_mtime, isd))
        return len(out)
    py_scan_ms, _ = median_ms(py_scan_only, warmup=1, trials=5)
    rust_scan_ms = None
    if py_rust.is_rust_available():
        rust_scan_ms, _ = median_ms(lambda: py_rust.scan_folder_rust(ctx["sdir"], on_dir_done=lambda d, f: None), warmup=1, trials=5)
    add_row("folder_scan (2,000 files)", statistics.median(air_scan_vals), py_scan_ms, rust_ms=rust_scan_ms, note="Win32 UTF-8 vs os.scandir vs Rayon")

    # 12. ZIP creation (10 files)
    zfiles = ctx["clist"][:10]
    zip_out = os.path.join(WORK, "bench.zip")
    air_zip_vals = []
    for _ in range(5):
        rr = subprocess.run([VF_EXE, "zip", zip_out] + zfiles, capture_output=True, text=True, check=True)
        mm = re.search(r"elapsed_us=(\d+)", rr.stdout)
        air_zip_vals.append(int(mm.group(1)) / 1000.0)
    def py_zip():
        with zipfile.ZipFile(os.path.join(WORK, "py.zip"), "w", zipfile.ZIP_STORED) as zf:
            for p in zfiles:
                zf.write(p, arcname=os.path.basename(p))
    py_zip_ms, _ = median_ms(py_zip, warmup=1, trials=5)
    add_row("zip_store (10 files)", statistics.median(air_zip_vals), py_zip_ms, note="pure-Air 256-LUT CRC32 + STORE")

    # Print table
    print("\n| Workload | **Air `vf.exe` (ms)** | Python `core.py` (ms) | Rust DLL (ms) | **Speedup vs Py** | Notes |")
    print("| :--- | ---: | ---: | ---: | ---: | :--- |")
    for name, am, pm, rm, sp, note in rows:
        rs = f"{rm:.2f}" if rm is not None else "—"
        print(f"| `{name}` | **{am:.2f}** | {pm:.2f} | {rs} | **{sp:.2f}x** | {note} |")

    # Save report
    air_kb = os.path.getsize(VF_EXE) / 1024.0
    rust_kb = os.path.getsize(os.path.join(VF_PY_DIR, "backend", "voucher_engine.dll")) / 1024.0
    print(f"\nBinary size: vf.exe = {air_kb:.1f} KB (100% pure Air) | voucher_engine.dll = {rust_kb:.1f} KB ({rust_kb/air_kb:.1f}x larger, scanner only)")

    md = [
        "# Voucher Finder — Air v0.6 Rewrite Benchmark",
        "",
        f"- **Air binary:** `vf.exe` (**{air_kb:.1f} KB** — 100% standalone native x86-64, zero Python/Rust runtime)",
        f"- **Air source:** `vf.air` (**{os.path.getsize(r'D:\\Air\\voucher_finder\\vf.air')/1024:.1f} KB**, 92 functions)",
        f"- **Original Rust DLL:** `voucher_engine.dll` (**{rust_kb:.1f} KB**, **{rust_kb/air_kb:.1f}× larger**, folder scanner only)",
        f"- **Dataset:** {n_entries:,} real Voucher Finder entries (`.json.gz` {os.path.getsize(ctx['gz_path'])/1048576:.2f} MB → `.vfidx` {os.path.getsize(ctx['vfidx_path'])/1048576:.2f} MB)",
        "",
        "| Workload | **Air `vf.exe` (ms)** | Python `core.py` (ms) | Rust DLL (ms) | **Speedup vs Py** | Notes |",
        "| :--- | ---: | ---: | ---: | ---: | :--- |",
    ]
    for name, am, pm, rm, sp, note in rows:
        rs = f"{rm:.2f}" if rm is not None else "—"
        md.append(f"| `{name}` | **{am:.2f}** | {pm:.2f} | {rs} | **{sp:.2f}×** | {note} |")
    open(r"D:\Air\voucher_finder\results.md", "w", encoding="utf-8").write("\n".join(md) + "\n")
    print("\nSaved D:\\Air\\voucher_finder\\results.md")


if __name__ == "__main__":
    main()
