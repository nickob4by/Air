# Pure-Air Compiler & Runtime Foundations — Design Doc

Date: 2026-12-29
Status: Draft (awaiting user approval)
Repo: `/home/nickopgs/Projects/Air`

## 1. Intent and Why

The user wants to rebuild **WordCraft 0.22.0** (687 commands, 529 catalog features, 12 file formats) from scratch in **pure Air** — matching its behavior without falling back to a heavy C/GTK/WebKit2GTK host shell.

Before building WordCraft itself, Air's compiler and runtime have concrete gaps that block pure-Air desktop applications:
1. A **dialect split** (`Y57` means TCP connect in the self-hosted Linux compiler and `v8f32` float splat in the Blood bootstrap compiler).
2. **No indirect calls / function pointers** (needed for 687-command dispatch tables and callbacks).
3. **No `libm` math intrinsics** beyond `sqrt`/`fma` (needed for layout geometry, bezier curves, charts, equations, and PDF rendering).
4. **No 16-bit unaligned loads/stores** (needed for OpenType/TrueType, ZIP, OLE2/CFB, UTF-16).
5. **No Unix socket / `SCM_RIGHTS` / `memfd` / `mmap` / generic `poll` intrinsics** (needed for a pure-Air Wayland client and software framebuffer).
6. **Limited ergonomics in `air_asm` (`.airs`)** for large multi-file projects (includes, named constants/struct offsets).

This design covers **Phase A**: closing those foundational gaps in Air cleanly and verifiably, without breaking existing installed binaries or tools.

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- Unify the intrinsic numbering table across `bootstrap/*.blood`, `spec/`, and `tools/observer/` so every `Y<n>` has exactly one meaning, arity, and type signature verified before LLVM IR emission.
- Add **indirect function calls** and **function address references** to Air's IR, verifier, and LLVM backend.
- Add **math intrinsics** (`floor`, `ceil`, `round`, `sin`, `cos`, `atan2`, `pow`, `exp`, `log`) mapped to LLVM intrinsics / `libm`.
- Add **16-bit unaligned LE load/store** intrinsics.
- Add **pure-Air desktop OS intrinsics**: Unix domain sockets (`socket`, `connect`, `sendmsg`/`recvmsg` with fd passing), `memfd_create`, `ftruncate`, `mmap`/`munmap`, and multi-fd `poll`.
- Extend `air_asm` (`.airs`) with constant expressions / struct-offset helpers and multi-file include support so WordCraft modules stay readable.
- Verify every new capability with unit tests (`blood test`), LLVM IR compilation checks (`clang -c`), and small end-to-end pure-Air probes (including a tiny Wayland SHM probe).

### Non-Goals
- Building WordCraft itself (that follows in subsequent phases once Phase A lands).
- Upgrading `airv lift` to decompile stripped Rust binaries (deferred / Phase B if still wanted).
- Replacing or overwriting `/home/nickopgs/.local/bin/air` during development (everything builds into `build/bin/`).
- Breaking existing `make check`, `make smoke`, or `make audit-apps` behavior.

### Anti-Goals
- Introducing a GTK/WebKit/C host runtime to paper over missing Air intrinsics (the user explicitly asked for pure Air).
- Silently changing `Y` IDs without updating callers and adding verifier tests — silent arity/type mismatches (like the current `Y57` bug) must be rejected with `E04`/`E06`.

## 3. Constraints
- **Target platform:** Linux x86-64 (POSIX + Wayland). Keep LLVM IR clean so Windows/other targets can stub unsupported OS intrinsics later.
- **Compiler architecture:** Changes land first in the readable, tested Blood compiler (`bootstrap/*.blood`), compiled to `build/bin/bootstrap`. Existing `compiler/air.air` (85 KB self-hosted) is updated only after the `bootstrap` spec and tests are green, or kept in sync for the intrinsic table in a dedicated follow-up step.
- **Single-pass `.air` binary IR:** Preserve zero-whitespace, compact 1-byte opcodes and strict SSA ID ordering.
- **No silent fallbacks:** Verifier must check exact operand count and types for every new opcode and `Y` intrinsic.

## 4. Approaches Considered

| Approach | Description | Trade-offs |
| --- | --- | --- |
| **A1. Direct edits to `bootstrap/*.blood` + verified probes (Chosen)** | Implement unified intrinsic table, indirect calls, math, 16-bit LE, and Unix/Wayland OS intrinsics in `bootstrap/*.blood` with unit tests, then sync `spec/` and `air_asm`. | Readable, typed, has existing Blood unit tests (`parse_tests`, `verify_tests`, `opt_tests`, `x64_tests`). Avoids error-prone hand-editing of 85 KB nameless `compiler/air.air` until the spec is proven. |
| **A2. Edit `compiler/air.air` directly** | Patch the self-hosted `.air` IR in place. | Keeps self-hosting in lockstep immediately, *but* hand-editing raw numeric SSA with zero names/comments is slow, brittle, and hard to verify. |
| **A3. Add a `dlopen`/`dlsym` FFI shim (`air_desktop.c` style)** | Skip OS/math intrinsics and call libc/libwayland via C helpers. | Faster upfront, *but* violates the user's goal of a pure-Air foundation and reintroduces the C runtime dependency. |

**Picked:** **A1** (chosen as our architectural call to deliver Phase A safely and testably; user picked Phase A over Phase B).

## 5. Design Specification

### 5.1 Unified Intrinsic Table (resolving `Y57` without breaking `air_ocr`)
- Audit found `apps/air_ocr/*.air` already uses **`Y57`–`Y64`** (bootstrap `v8f32` / math ops), while `tools/air-browser/air-browser.air` uses **`Y57`** as `tcp_connect`.
- Assign **distinct, non-overlapping IDs** for all new Phase A intrinsics starting at **`Y70`** (zero collision with `Y0`–`Y64`):
  - Resolve `Y57` explicitly: preserve `Y57` as `tcp_connect(host:p, port:i)->i` in the unified table and migrate `air_ocr`'s `v8f32` splat (or assign `v8f32` ops to `Y65`–`Y69` after auditing `bootstrap/codegen_llvm.blood` + `apps/air_ocr/*.air`), with strict arity/type checks in both `verify.blood` and `codegen_llvm.blood`.
  - `Y70`–`Y79` — **Math (`libm`, pure `memory(none)`)**:
    - `Y70(x:f)->f` `floor`
    - `Y71(x:f)->f` `ceil`
    - `Y72(x:f)->f` `round`
    - `Y73(x:f)->f` `sin`
    - `Y74(x:f)->f` `cos`
    - `Y75(y:f,x:f)->f` `atan2`
    - `Y76(x:f,y:f)->f` `pow`
    - `Y77(x:f)->f` `exp`
    - `Y78(x:f)->f` `log`
    - `Y79(x:f)->f` `fabs`
  - `Y80`–`Y81` — **16-bit unaligned LE**:
    - `Y80(p:p, off:i)->u` `load16_le` (zext to `u64`)
    - `Y81(p:p, off:i, v:i)->i` `store16_le`
  - `Y82`–`Y90` — **Pure-Air Desktop / Wayland OS intrinsics**:
    - `Y82(path:p)->i` `unix_connect` (`AF_UNIX`, `SOCK_STREAM`)
    - `Y83(fd:i, buf:p, len:i, pass_fd:i)->i` `unix_sendmsg` (optional single `SCM_RIGHTS` fd when `pass_fd >= 0`)
    - `Y84(fd:i, buf:p, len:i, out_fd_ptr:p)->i` `unix_recvmsg` (writes received fd or `-1` to `out_fd_ptr`)
    - `Y85(name:p)->i` `memfd_create` (`MFD_CLOEXEC`)
    - `Y86(fd:i, size:i)->i` `ftruncate`
    - `Y87(fd:i, size:i, prot:i)->p` `mmap_fd` (`MAP_SHARED`, offset 0; returns null on failure)
    - `Y88(ptr:p, size:i)->i` `munmap`
    - `Y89(fds_ptr:p, n:i, timeout_ms:i)->i` `poll_fds` (array of `(i32 fd, i16 events, i16 revents)` matching POSIX `struct pollfd`)
    - `Y90(fd:i)->i` `fd_close`
- Both `verify.blood` and `codegen_llvm.blood` validate exact arity and operand types for every `Y` ID and reject mismatches with `E04`/`E06`.

> **Call made:** Preserving `Y57` as `tcp_connect` matches the existing `air-browser.air`, `tools/observer/regression.md`, and installed self-hosted `air`. Reassigning the `bootstrap`-only `v8f32` splat requires auditing `apps/*/*.air` first so we can migrate or provide a compatibility alias cleanly.

### 5.2 Indirect Calls & Function Pointers
- Add two minimal opcodes to `ir.blood`, `parse.blood`, `verify.blood`, and `codegen_llvm.blood`:
  - `h<fn>` (value-producing → `p`): address of function `<fn>` (`@f<fn>`).
  - `kI`? No — avoid colliding with `k` constants! Let's check unused 1-byte opcodes in `bootstrap/parse.blood` during planning, and use one clean opcode for indirect call returning a value (e.g. `I<ret><fp_reg>(<args>)`) and one for void indirect call if needed (or reuse `I` with `<ret>=v`).
- Verifier checks that `<fp_reg>` has type `p` and `<ret>` is a valid return type; LLVM backend emits an indirect `call <ret> %fp(<typed args>)`.
- Enables O(1) dispatch tables for WordCraft's 687 commands (`table[cmd_id]` → function pointer) without giant `if/else` chains.

### 5.3 `air_asm` (`.airs`) Ergonomics
- Audit `tools/air_asm/main.blood` (currently 354 lines) and add only what large multi-file `.airs` projects actually need:
  - `const NAME = <int>` declarations usable in instruction operands (for struct field offsets, Wayland opcodes, WordCraft command IDs).
  - `include "path.airs"` with cycle protection.
  - Clear line-numbered error messages on unknown symbols.

### 5.4 Verification Strategy
- `cd bootstrap && blood check && blood test` (existing + new parse/verify/codegen tests for `Y57`–`Y83` and indirect calls).
- Compile emitted LLVM IR for each new intrinsic group with `clang -c -x ir` and run small probe binaries:
  - Indirect call dispatch table probe (selects and invokes one of 4 functions by index).
  - Math probe (`sin`, `cos`, `atan2`, `pow`, `floor`, `ceil`, `round`, `exp`, `log`, `fabs`).
  - 16-bit LE round-trip probe.
  - `memfd_create` + `ftruncate` + `mmap` + `munmap` + `poll_fds` probe.
- Run `make check smoke` to verify no regressions in existing Air tools/examples.
- Update `spec/agent.md`, `spec/v0.1.md`, and `tools/observer/regression.md` to reflect the unified intrinsic table.

## 6. Left to the Builder
- Exact unused 1-byte opcode character(s) for function-ref and indirect-call (picked after inspecting `bootstrap/parse.blood`).
- Exact `Y58`–`Y62` slot assignments after auditing `bootstrap/verify.blood` and `apps/*/*.air`.
- Exact error-handling convention for `mmap_fd` failure (returning `kp0` / null vs sentinel — returning null matches `malloc`/`fopen`).
- Whether to also mirror the new opcodes/intrinsics into `compiler/air.air` immediately or as a separate follow-up once `build/bin/bootstrap` passes all probes.
