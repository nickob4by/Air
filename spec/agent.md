# Air Agent Sheet (`air.exe` v0.5)

Emit valid, fast `.air` programs on the first try. Strictly single-pass, zero whitespace outside `ks`, zero names, zero comments.

## Layout
```
A1<fn>($<fn>)*
<fn>    := F<ret><params>:<block>(|<block>)*
<block> := B<bparams>:<inst>(;<inst>)*
```
- Entry function: `f0` (IDs implicit `0,1,2,...`). Block IDs `0,1,...` per fn; `b0` params **must** match `<params>`.
- Value IDs (SSA registers): implicit `0,1,2,...` per fn. Every block param and every value-producing op allocates the next ID in strict block order. No leading zeros on numbers (`0` ok), no `-0`.
- Types (1 byte): `i`=`i64`, `u`=`u64`, `f`=`f64`, `q`=`i1`, `p`=`ptr`, `P`=`noalias ptr` (fn headers only), `v`=`void` (return only), `b`=`u8`, `d`=`i32`, `w`=`u32`, `e`=`f32`, `W`=`v4i64`, `D`=`v4f64`.

## Opcodes
**Value-producing (allocates next reg):**
- `ki<n>` `ku<n>` `kb<n>` `kd<n>` `kw<n>` `kf<x>` `ke<x>` `kq0|1` `kp0` (null ptr)
- `ks<len>:<raw_bytes>` (NUL-terminated `.rodata` ptr; reads exact `<len>` bytes verbatim, including spaces/`\n`/`;`/`|`/`$`)
- `a<r1>,<r2>` `s` `m` `d` `r` (arith/rem; prefix `!` on `a`/`s`/`m`/`d` for `nsw`/`nuw`/`fast`)
- `A` (`&`) `O` (`|`) `X` (`^`) `S` (`<<`) `H` (`>>`, `ashr`/`lshr`) — `i`/`u`
- `E` `N` `L` `G` (comparisons → `q`; `E`/`N` allow `p`)
- `l<ty><p>,<i>` (typed elem load) · `g<p>,<i>` (byte load zext→`i`) · `z<p>,<i>` (byte ptr offset `p+i→p`)
- `C<ty><r>` (scalar cast: `i<->u`, `i/u<->f`, `q<->i/u`, `p<->i/u`, `p->q`, same→same) · `Q<c>,<t>,<f>` (branchless select)
- `c<fn>(<args>)` (call non-void fn) · `h<fn>` (function pointer ref → `p`) · `I<ret><fp>(<args>)` (indirect call through `p`, `ret=v` allocates no reg)
- `Y<id>(<args>)` — OS/libc/CPU intrinsics:
  - `Y0(n)->p` malloc · `Y1(path,mode)->p` fopen · `Y2(buf,n,fp)->i` fread · `Y3(buf,n,fp)->i` fwrite · `Y4(fp)->i` fclose · `Y5(cmd)->i` system
  - `Y6()->i` argc · `Y7(i)->p` argv[i] (bounds-checked) · `Y8(p)->i` free · `Y9(buf,n)->i` stdout · `Y10(buf,n)->i` stderr · `Y11(n)->p` calloc(n,1)
  - `Y12(p,n)->p` realloc · `Y13(dst,src,n)->p` memcpy · `Y14(dst,val,n)->p` memset · `Y15(a,b,n)->i` memcmp
  - Pure (keep `memory(none)`): `Y16(x,n)->same` rotl64 · `Y17(x,n)->same` rotr64 · `Y18(x)->same` bswap64 · `Y19(x)->same` ctz64 · `Y20(x)->same` clz64 · `Y21(x)->same` popcnt64 · `Y22(x)->f` sqrt · `Y23(a,b,c)->f` fma
  - Unaligned LE byte-offset: `Y24(p,off)->u` load64 · `Y25(p,off)->u` load32 · `Y26(p,off,v)->i` store64 · `Y27(p,off,v)->i` store32
  - SIMD AVX2 (`W`=`v4i64`, `D`=`v4f64`; all pure except `Y30`–`Y32`): `Y28(x)->W` splat · `Y29(x)->D` splat · `Y30(p,off)->W` load · `Y31(p,off)->D` load · `Y32(p,off,v)->i` store · `Y33(v,lane)->i` extract · `Y34(v,lane)->f` extract · `Y35(v)->i` hsum · `Y36(v)->f` hsum · `Y37(a,b,c)->D` vfma
  - Clock & process pipe (v0.5.2): `Y38()->i` monotonic clock ns (QPC) · `Y39(cmd)->p` popen `"rb"` · `Y40(fp)->i` pclose (exit code)
  - OS / FS / TCP (v0.6, Windows UTF-8): `Y41(dir)->p` dir_open · `Y42(it,name_buf,meta3)->i` dir_next · `Y43(it)->i` dir_close · `Y44(path,meta3)->i` stat · `Y45(path)->i` mkdir · `Y46(path)->i` remove · `Y47(old,new)->i` rename · `Y48(host,port)->i` tcp_listen · `Y49(lfd)->i` tcp_accept · `Y50(fd,buf,n)->i` tcp_recv · `Y51(fd,buf,n)->i` tcp_send · `Y52(fd)->i` tcp_close · `Y53(ms)->i` sleep_ms · `Y54()->i` epoch_s · `Y55(path,args)->i` shell_open · `Y56(fd,ms)->i` tcp_poll · `Y57(host,port)->i` tcp_connect
  - Vector / Threads / Math / LE16 / Desktop OS (bootstrap unified): `Y63(fid,ctx)->i` thread_spawn · `Y64(handle)->i` thread_join · `Y65(x:e)->V` v8f32_splat · `Y70`–`Y79` pure `libm` (`floor`, `ceil`, `round`, `sin`, `cos`, `atan2(y,x)`, `pow(x,y)`, `exp`, `log`, `fabs`) · `Y80(p,off)->u` load16_le · `Y81(p,off,v)->i` store16_le · `Y82(path)->i` unix_connect · `Y83(fd,buf,len,pass_fd)->i` unix_sendmsg · `Y84(fd,buf,len,out_fd_ptr)->i` unix_recvmsg · `Y85(name)->i` memfd_create · `Y86(fd,sz)->i` ftruncate · `Y87(fd,sz,prot)->p` mmap_fd · `Y88(p,sz)->i` munmap · `Y89(fds,n,ms)->i` poll_fds · `Y90(fd)->i` fd_close
  - Calling `Y6`/`Y7` with `F..` (`f0()->i`) runs in raw CLI mode (exit code = `f0` return value).

**Void (no reg):** `w<p>,<i>,<v>` (typed store) · `p<p>,<i>,<v>` (byte store) · `x<fn>(<args>)` (call void fn)

**Terminators (end every block, no reg):**
- `J<blk>(<args>)` — jump with block args
- `T[+|-]<cond>?<bT>(<aT>):<bF>(<aF>)` — branch (`+` likely 2000:1, `-` unlikely 1:2000)
- `R<r>` (or `R` for void)

## CLI
- `air.exe check <f.air...>`, `air.exe ir <f.air...> [--raw|--guard]`
- `air.exe build <f.air...> [-o out.exe] [--guard]` → lean stripped `-O3 -march=native` `.exe` (**10–12 KB**); `--guard` adds overflow/div0/null/UAF/bounds traps; multiple `.air` files auto-remap `c`/`x` IDs
- `air_x64.exe build --fast <f.air> -o <out.exe>` → zero-Clang direct x86-64 `.exe` (**1.5–2.5 KB**, int/ptr/byte/`C`/`Q`/`Y0,6,7,8,9,10,11`)
- `air_wasm.exe <f.air> [-o out.wasm] [--name fn] [--js]` → zero-Clang direct WebAssembly `.wasm` (**200–756 B**, `i64`/`f64`/`f32`, typed `l`/`w`, `Y22` sqrt, SIMD128 `f64x2` for `Y29,31,36,37`, multi-param, auto `memory.grow`; `--js` emits `.wasm.mjs` + `.wasm.d.ts` with `alloc`/`writeF64`/`readF64`/`writeBytes`/`readBytes`)
- `airverything.exe rewrite <f.py|.js|.ts|.c> [--wasm] [-o out] [--guard] [--args A] [--verify] [--bench]`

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
