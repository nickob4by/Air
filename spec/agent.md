# Air Agent Sheet (`air.exe` v0.3)

Emit valid, fast `.air` programs on the first try. Strictly single-pass, zero whitespace outside `ks`, zero names, zero comments.

## Layout
```
A1<fn>($<fn>)*
<fn>    := F<ret><params>:<block>(|<block>)*
<block> := B<bparams>:<inst>(;<inst>)*
```
- Entry function: `f0` (IDs implicit `0,1,2,...`). Block IDs `0,1,...` per fn; `b0` params **must** match `<params>`.
- Value IDs (SSA registers): implicit `0,1,2,...` per fn. Every block param and every value-producing op allocates the next ID in strict block order. No leading zeros on numbers (`0` ok), no `-0`.
- Types (1 byte): `i`=`i64`, `u`=`u64`, `f`=`f64`, `q`=`i1`, `p`=`ptr`, `P`=`noalias ptr` (fn headers only), `v`=`void` (return only).

## Opcodes
**Value-producing (allocates next reg):**
- `ki<n>` `ku<n>` `kf<x>` `kq0|1` `kp0` (null ptr)
- `ks<len>:<raw_bytes>` (NUL-terminated `.rodata` ptr; reads exact `<len>` bytes verbatim, including spaces/`\n`/`;`/`|`/`$`)
- `a<r1>,<r2>` `s` `m` `d` `r` (arith/rem; prefix `!` on `a`/`s`/`m`/`d` for `nsw`/`nuw`/`fast`)
- `A` (`&`) `O` (`|`) `X` (`^`) `S` (`<<`) `H` (`>>`, `ashr`/`lshr`) — `i`/`u`
- `E` `N` `L` `G` (comparisons → `q`; `E`/`N` allow `p`)
- `l<ty><p>,<i>` (typed elem load) · `g<p>,<i>` (byte load zext→`i`) · `z<p>,<i>` (byte ptr offset `p+i→p`)
- `c<fn>(<args>)` (call non-void fn)
- `Y<id>(<args>)` — OS/libc intrinsics:
  - `Y0(n)->p` malloc · `Y1(path,mode)->p` fopen · `Y2(buf,n,fp)->i` fread · `Y3(buf,n,fp)->i` fwrite · `Y4(fp)->i` fclose · `Y5(cmd)->i` system
  - `Y6()->i` argc · `Y7(i)->p` argv[i] (bounds-checked) · `Y8(p)->i` free · `Y9(buf,n)->i` stdout · `Y10(buf,n)->i` stderr · `Y11(n)->p` calloc(n,1)
  - Calling `Y6`/`Y7` with `F..` (`f0()->i`) runs in raw CLI mode (exit code = `f0` return value).

**Void (no reg):** `w<p>,<i>,<v>` (typed store) · `p<p>,<i>,<v>` (byte store) · `x<fn>(<args>)` (call void fn)

**Terminators (end every block, no reg):**
- `J<blk>(<args>)` — jump with block args
- `T[+|-]<cond>?<bT>(<aT>):<bF>(<aF>)` — branch (`+` likely 2000:1, `-` unlikely 1:2000)
- `R<r>` (or `R` for void)

## CLI
- `air.exe check <f.air>` → `OK` (exit 0) or `E<dd>@<off>` (exit 1)
- `air.exe ir <f.air> [--raw]` → LLVM IR to stdout
- `air.exe build <f.air> -o <out.exe>` → lean stripped `-O3 -march=native` `.exe` (**10 KB**)
- `air_x64.exe build --fast <f.air> -o <out.exe>` → zero-Clang direct x86-64 `.exe` (**1.5–2.5 KB**, int/ptr/byte/`Y0,6,8,9,10`)

## Error Codes
`E01` bad header · `E02` unexpected byte/ws · `E03` unknown op/type · `E04` type mismatch · `E05` undef/non-dom reg/blk/fn · `E06` arity mismatch · `E07` bad terminator · `E08` entry params mismatch · `E09` overflow

## Verified Templates
**Hello world (49 B → 10 KB `.exe` / 1.5 KB `--fast`):**
```
A1Fi:B:ks12:hello world\n;ki12;Y9(0,1);Y6();ki0;R4
```
*(replace `\n` with literal LF byte 0x0A)*

**Recursive `fib(n)` (73 B):**
```
A1Fii:Bi:ki2;L0,1;T2?1():2()|B:R0|B:ki1;s0,3;c0(4);ki2;s0,6;c0(7);a5,8;R9
```

**Iterative loop with block args + `!` + `T+` (`sum_mod`, 86 B):**
```
A1Fii:Bi:ki0;ki0;ki97;ki1;J1(1,2)|Bii:L5,0;T+7?2():3()|B:r5,3;!a6,8;!a5,4;J1(10,9)|B:R6
```

## Rules for Fast Code
- Use `!a`/`!s`/`!m` (`nsw`/`nuw`) on loop counters/accumulators where overflow cannot occur.
- Use `T+` on hot loop back-edges, `T-` on rare exit/error checks (skip hints on ~50/50 branches).
- Keep functions free of `l`/`g`/`w`/`p`/`Y` when possible — compiler auto-emits `memory(none)`.
- Hoist invariants to `b0` so inner loops don't carry extra block params.
- Verify every generated file with `air.exe check` before building.
