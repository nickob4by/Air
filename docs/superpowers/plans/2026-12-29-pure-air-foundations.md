# Pure-Air Compiler & Runtime Foundations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade Air's Blood bootstrap compiler (`bootstrap/*.blood`) and assembler (`tools/air_asm/main.blood`) with a unified intrinsic table, indirect calls/function pointers, `libm` math intrinsics (`Y70`–`Y79`), 16-bit unaligned LE memory ops (`Y80`–`Y81`), pure-Air Wayland/POSIX OS intrinsics (`Y82`–`Y90`), and `.airs` constants/includes so pure-Air WordCraft can be built without a C/GTK/WebKit host runtime.

**Architecture:** All compiler changes land in `bootstrap/*.blood` (building into `build/bin/bootstrap`), keeping `/home/nickopgs/.local/bin/air` untouched. Each task follows TDD: add failing Blood unit tests (and runtime C/LLVM probes where OS behavior matters), implement the minimal change in `ir.blood`/`parse.blood`/`verify.blood`/`codegen_llvm.blood`, verify with `blood test` + `clang`, and commit.

**Tech Stack:** Blood (`~/.blood/bin/blood`), Air IR (`A1`), LLVM IR + Clang (`-x ir`, `-lm`), Linux x86-64 POSIX/Wayland ABI.

**Spec:** [2026-12-29-pure-air-foundations-design.md](../specs/2026-12-29-pure-air-foundations-design.md)

## Global Constraints
- Target platform: Linux x86-64 (POSIX + Wayland).
- Never overwrite `/home/nickopgs/.local/bin/air`; build into `build/bin/bootstrap` and `build/bin/air_asm`.
- Preserve single-pass `.air` binary IR (zero whitespace outside `ks`, compact 1-byte opcodes, strict SSA ID ordering).
- Verifier must reject invalid intrinsic arity/types with `E04`/`E06` before LLVM IR emission.
- Zero regression on existing `bootstrap` tests, `make check`, and `make smoke`.
- Zero C/GTK/WebKit host shim introduced for desktop/OS features.

## Review Focus
1. `Y57` called with 1 float (`A1Fie:Be:Y57(0);ki0;R2`) must fail verification with `E06` (arity mismatch) instead of silently emitting broken LLVM IR.
2. Indirect call `I<ret><fp>(<args>)` where `<fp>` is not `Ptr` (e.g. an `I64`) must fail with `E04`; `h<fn>` with an out-of-range function ID must fail with `E05`.
3. `unix_sendmsg` / `unix_recvmsg` with `pass_fd == -1` must send/receive plain bytes without attaching or leaking a control message (`cmsg`), and `unix_recvmsg` must write `-1` to `out_fd_ptr` when no fd is received.
4. `mmap_fd` with an invalid fd or `size <= 0` must return null (`kp0`) without crashing.
5. `air_asm` `include "path.airs"` with a circular include (`a.airs` -> `b.airs` -> `a.airs`) must fail cleanly with a line-numbered error instead of looping forever.

---

### File Structure
- Modify: `bootstrap/ir.blood` — add `OpKind.FnRef` and `OpKind.CallIndirect`.
- Modify: `bootstrap/parse.blood` — parse `h<fn>` (ASCII `104`) and `I<ret><fp_reg>(<args>)` (ASCII `73`).
- Modify: `bootstrap/verify.blood` — verify `FnRef`, `CallIndirect`, unified `Y57` (`tcp_connect`) / `Y65` (`v8f32_splat`), and `Y70`–`Y90`.
- Modify: `bootstrap/codegen_llvm.blood` — emit `FnRef`, `CallIndirect`, purity classification, `Y57`/`Y65`, `Y70`–`Y79` (`libm`), `Y80`–`Y81` (16-bit LE), and `Y82`–`Y90` (POSIX/Wayland C-ABI declarations & inline wrappers).
- Modify: `bootstrap/parse_tests.blood`, `bootstrap/verify_tests.blood` — unit tests for new opcodes and intrinsics.
- Modify: `apps/air_ocr/*.air` — migrate `v8f32_splat` calls from `Y57` to `Y65`.
- Modify: `tools/air_asm/main.blood` — add `const NAME = <int>`, `include "path.airs"` with cycle detection, and line-numbered errors.
- Modify: `spec/agent.md`, `spec/v0.1.md`, `tools/observer/regression.md` — document the unified intrinsic table and new opcodes.

---

### Task 1: Unify `Y57` (`tcp_connect`) and migrate `v8f32_splat` to `Y65`

**Files:**
- Modify: `bootstrap/verify.blood:485-535`
- Modify: `bootstrap/codegen_llvm.blood:90-105, 130-145` (plus the `Y57` lowering site in `codegen_llvm.blood`)
- Modify: `apps/air_ocr/*.air` (only occurrences of `Y57(`)
- Modify: `bootstrap/verify_tests.blood`

**Interfaces:**
- Produces:
  - `Y57(host:p, port:i) -> i` (`tcp_connect`, impure)
  - `Y65(x:e) -> V` (`v8f32_splat`, pure)
  - `verify_module` rejects `A1Fie:Be:Y57(0);ki0;R2` with `AirError { code: 6, .. }` (`E06`).

- [ ] **Step 1: Locate exact `Y57` lowering lines in `bootstrap/codegen_llvm.blood` and occurrences in `apps/air_ocr/*.air`**
  Run: `grep -n "57" bootstrap/codegen_llvm.blood && grep -n "Y57(" apps/air_ocr/*.air`
  Expected: Exact line numbers for `Y57` lowering in `codegen_llvm.blood` and every `Y57(` call in `apps/air_ocr/*.air`.

- [ ] **Step 2: Write failing tests in `bootstrap/verify_tests.blood`**
  Add tests asserting:
  - `verify_y57_tcp_connect_ok`: `"A1Fipi:Bpi:Y57(0,1);R2"` passes `parse` + `verify`.
  - `verify_y57_float_splat_rejected`: `"A1Fie:Be:Y57(0);ki0;R2"` fails `verify` with `code == 6`.
  - `verify_y65_v8f32_splat_ok`: `"A1FVe:Be:Y65(0);R1"` passes `parse` + `verify`.

- [ ] **Step 3: Run Blood tests to verify failure**
  Run: `cd /home/nickopgs/Projects/Air/bootstrap && blood test`
  Expected: New `Y57`/`Y65` tests FAIL.

- [ ] **Step 4: Update `bootstrap/verify.blood`, `bootstrap/codegen_llvm.blood`, and `apps/air_ocr/*.air`**
  - In `verify.blood`: move `v8f32_splat` from `id == 57` to `id == 65` (arity 1, arg `TypeTag.F32`, ret `TypeTag.V8F32`). Set `id == 57` to arity 2, arg0 `TypeTag.Ptr`, arg1 `is_int`, ret `TypeTag.I64`.
  - In `codegen_llvm.blood`: update `compute_pure` (`inst.a == 65` pure, `57` impure), update `has_os_intrinsics` to include `inst.a == 57`, move `v8f32_splat` LLVM lowering from `57` to `65`, and emit `tcp_connect` helper (`@__air_tcp_connect(ptr %host, i64 %port) -> i64`) for `57`.
  - In `apps/air_ocr/*.air`: replace `Y57(` with `Y65(`.

- [ ] **Step 5: Run tests and verify no regression**
  Run: `cd /home/nickopgs/Projects/Air/bootstrap && blood check && blood test`
  Expected: All tests PASS.

- [ ] **Step 6: Commit**
  ```bash
  git add bootstrap/verify.blood bootstrap/codegen_llvm.blood bootstrap/verify_tests.blood apps/air_ocr/
  git commit -m "fix(air): unify Y57 as tcp_connect and move v8f32_splat to Y65"
  ```

---

### Task 2: Add indirect calls (`I`) and function references (`h`)

**Files:**
- Modify: `bootstrap/ir.blood:18-55`
- Modify: `bootstrap/parse.blood:500-515`
- Modify: `bootstrap/verify.blood:535-565`
- Modify: `bootstrap/codegen_llvm.blood` (in `compute_pure` and instruction emitter)
- Modify: `bootstrap/parse_tests.blood`, `bootstrap/verify_tests.blood`

**Interfaces:**
- Produces:
  - `OpKind.FnRef`: syntax `h<fn>` (ASCII `104`). Produces `TypeTag.Ptr` (`@f<fn>`). `inst.a = fn_id`.
  - `OpKind.CallIndirect`: syntax `I<ret><fp_reg>(<args>)` (ASCII `73`). `inst.ty = ret`, `inst.a = fp_reg`, `inst.arg_start`/`inst.arg_len = args`. If `ret == TypeTag.Void`, allocates no register; otherwise allocates `next_reg` with type `ret`.
  - Impurity rule: functions containing `OpKind.CallIndirect` are conservatively marked impure in `compute_pure`.

- [ ] **Step 1: Write failing parse & verify tests**
  Add to `parse_tests.blood` / `verify_tests.blood`:
  - `verify_fn_ref_and_indirect_call_ok`: `"A1Fii:Bi:h1;Ii1(0);R2$Fii:Bi:ki1;!a0,1;R2"` passes `parse` + `verify`.
  - `verify_fn_ref_void_indirect_ok`: `"A1Fvi:Bi:h1;Iv1(0);R$Fvi:Bi:R"` passes `parse` + `verify`.
  - `verify_fn_ref_oob_rejected`: `"A1Fpi:Bi:h9;R1"` fails `verify` with `code == 5`.
  - `verify_indirect_non_ptr_rejected`: `"A1Fii:Bi:Ii0(0);R1"` fails `verify` with `code == 4`.

- [ ] **Step 2: Run Blood tests to verify failure**
  Run: `cd /home/nickopgs/Projects/Air/bootstrap && blood test`
  Expected: FAIL (unknown `OpKind` / parse error `E03`).

- [ ] **Step 3: Implement `FnRef` and `CallIndirect` across `ir.blood`, `parse.blood`, `verify.blood`, `codegen_llvm.blood`**
  - `ir.blood`: add `FnRef` and `CallIndirect` variants to `OpKind`.
  - `parse.blood`: handle `104` (`h<fn>`) and `73` (`I<ret><fp_reg>(<args>)`, allowing `Void` in `type_from_byte`).
  - `verify.blood`: check `FnRef` (`inst.a < m.funcs.len()`, dst type `Ptr`); check `CallIndirect` (`fp_reg` is `Ptr`, every arg is non-`Void` and valid, dst allocated iff `inst.ty != TypeTag.Void`).
  - `codegen_llvm.blood`:
    - `FnRef`: emit `bitcast`? No, opaque pointers: `%r<dst> = select i1 true, ptr @f<fn>, ptr null` or direct `@f<fn>` stored in a tiny alias/inbounds zero gep (`getelementptr i8, ptr @f<fn>, i64 0`) so `%r<dst>` is a valid SSA register of type `ptr`.
    - `CallIndirect`: emit `%r<dst> = call <llvm_ty(ret)> %r<fp>(<typed args>)` (or `call void ...` when `Void`).
    - `compute_pure`: mark function impure if it contains `OpKind.CallIndirect`.

- [ ] **Step 4: Run Blood tests + runtime dispatch-table probe**
  Run:
  ```bash
  cd /home/nickopgs/Projects/Air/bootstrap && blood check && blood test && blood build --release -o ../build/bin/bootstrap
  ```
  Then emit LLVM IR for a 4-entry dispatch table probe (`h1`, `h2`, `h3`, `h4` stored in `malloc(32)`, loaded by index, called via `Ii`), compile with `clang -O2 -x ir`, run, and assert exact return value.
  Expected: All unit tests and probe PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add bootstrap/ir.blood bootstrap/parse.blood bootstrap/verify.blood bootstrap/codegen_llvm.blood bootstrap/parse_tests.blood bootstrap/verify_tests.blood
  git commit -m "feat(air): add FnRef (h) and CallIndirect (I) opcodes"
  ```

---

### Task 3: Add `libm` math intrinsics (`Y70`–`Y79`) and 16-bit LE ops (`Y80`–`Y81`)

**Files:**
- Modify: `bootstrap/verify.blood`
- Modify: `bootstrap/codegen_llvm.blood`
- Modify: `bootstrap/verify_tests.blood`

**Interfaces:**
- Produces (all `Y70`–`Y79` pure `memory(none)`, `Y80` load-only / `Y81` store/impure):
  - `Y70(x:f)->f` `floor` · `Y71(x:f)->f` `ceil` · `Y72(x:f)->f` `round`
  - `Y73(x:f)->f` `sin` · `Y74(x:f)->f` `cos` · `Y75(y:f,x:f)->f` `atan2`
  - `Y76(x:f,y:f)->f` `pow` · `Y77(x:f)->f` `exp` · `Y78(x:f)->f` `log` · `Y79(x:f)->f` `fabs`
  - `Y80(p:p,off:i)->u` `load16_le` (zext `i16` to `i64`)
  - `Y81(p:p,off:i,v:i)->i` `store16_le` (trunc `i64` to `i16`, returns `0`)

- [ ] **Step 1: Write failing tests in `bootstrap/verify_tests.blood`**
  Add tests asserting:
  - `verify_math_y70_y79_ok`: verifies arity/types for `Y70`–`Y79`.
  - `verify_math_wrong_type_rejected`: `Y73` passed an `i64` fails with `code == 4`.
  - `verify_load_store16_ok`: verifies `Y80(p, i)->u` and `Y81(p, i, i)->i`.

- [ ] **Step 2: Run Blood tests to verify failure**
  Run: `cd /home/nickopgs/Projects/Air/bootstrap && blood test`
  Expected: FAIL (`E03`).

- [ ] **Step 3: Implement `Y70`–`Y81` in `bootstrap/verify.blood` and `bootstrap/codegen_llvm.blood`**
  - `verify.blood`: add arity (`1` for `70..74,77..79`; `2` for `75,76,80`; `3` for `81`), arg types (`F64` for `70..79`), and return types (`F64` for `70..79`, `U64` for `80`, `I64` for `81`).
  - `codegen_llvm.blood`: mark `70..79` pure in `compute_pure`; declare `floor`, `ceil`, `round`, `sin`, `cos`, `atan2`, `pow`, `exp`, `log`, `fabs` (`declare double @name(...) nounwind memory(none)`) when used; emit unaligned `load i16, ptr %ptr, align 1` + `zext` for `Y80` and `trunc` + unaligned `store i16 ..., align 1` for `Y81`.

- [ ] **Step 4: Run Blood tests + runtime math & LE16 probe**
  Rebuild `build/bin/bootstrap`, compile a probe testing `floor(2.7)==2`, `ceil(2.1)==3`, `round(2.5)==3`, `sin(0)==0`, `cos(0)==1`, `pow(2,10)==1024`, `fabs(-3.5)==3.5`, and `Y81`/`Y80` storing/loading `0xBEEF` with `clang -O2 -lm -x ir`, and run it.
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add bootstrap/verify.blood bootstrap/codegen_llvm.blood bootstrap/verify_tests.blood
  git commit -m "feat(air): add libm math intrinsics (Y70-Y79) and 16-bit LE ops (Y80-Y81)"
  ```

---

### Task 4: Add pure-Air desktop / Wayland OS intrinsics (`Y82`–`Y90`)

**Files:**
- Modify: `bootstrap/verify.blood`
- Modify: `bootstrap/codegen_llvm.blood`
- Modify: `bootstrap/verify_tests.blood`

**Interfaces:**
- Produces (all impure, included in `has_os_intrinsics`):
  - `Y82(path:p)->i` `unix_connect` (`AF_UNIX`, `SOCK_STREAM`; returns fd or `-1`)
  - `Y83(fd:i, buf:p, len:i, pass_fd:i)->i` `unix_sendmsg` (if `pass_fd >= 0`, attaches single `SCM_RIGHTS` fd; else sends plain bytes)
  - `Y84(fd:i, buf:p, len:i, out_fd_ptr:p)->i` `unix_recvmsg` (writes received fd or `-1` to `i32` at `out_fd_ptr`)
  - `Y85(name:p)->i` `memfd_create` (`MFD_CLOEXEC`)
  - `Y86(fd:i, size:i)->i` `ftruncate`
  - `Y87(fd:i, size:i, prot:i)->p` `mmap_fd` (`MAP_SHARED`, offset 0; returns null on failure or if `fd < 0 || size <= 0`)
  - `Y88(ptr:p, size:i)->i` `munmap`
  - `Y89(fds_ptr:p, n:i, timeout_ms:i)->i` `poll_fds`
  - `Y90(fd:i)->i` `fd_close`

- [ ] **Step 1: Write failing tests in `bootstrap/verify_tests.blood`**
  Add tests asserting:
  - `verify_os_y82_y90_ok`: verifies arity/types for `Y82`–`Y90`.
  - `verify_mmap_fd_wrong_arity_rejected`: `Y87` with 2 args fails with `code == 6`.

- [ ] **Step 2: Run Blood tests to verify failure**
  Run: `cd /home/nickopgs/Projects/Air/bootstrap && blood test`
  Expected: FAIL (`E03`).

- [ ] **Step 3: Implement `Y82`–`Y90` in `bootstrap/verify.blood` and `bootstrap/codegen_llvm.blood`**
  - `verify.blood`: add arity (`1` for `82,85,90`; `2` for `86,88`; `3` for `87,89`; `4` for `83,84`), arg types, and return types.
  - `codegen_llvm.blood`: extend `has_os_intrinsics` to include `82..90`. Emit Linux x86-64 LLVM IR helpers calling libc (`socket`, `connect`, `sendmsg`, `recvmsg`, `memfd_create`, `ftruncate`, `mmap`, `munmap`, `poll`, `close`). Guard `mmap_fd` against `fd < 0 || size <= 0` and translate `MAP_FAILED` (`-1`) to `null`. Guard `unix_sendmsg`/`unix_recvmsg` so `pass_fd == -1` omits `cmsg` and missing `SCM_RIGHTS` writes `-1` to `out_fd_ptr`.

- [ ] **Step 4: Run Blood tests + runtime `memfd`/`mmap`/`poll` probe**
  Rebuild `build/bin/bootstrap`. Compile and run a pure-Air probe that creates a `memfd`, truncates it to 4096 bytes, `mmap_fd`s it, writes bytes, reads them back, `poll_fds` with 0 ms timeout, `munmap`s, `fd_close`s, and asserts `mmap_fd(-1, 4096, 3)` returns null.
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add bootstrap/verify.blood bootstrap/codegen_llvm.blood bootstrap/verify_tests.blood
  git commit -m "feat(air): add pure-Air Unix socket, memfd, mmap, and poll intrinsics (Y82-Y90)"
  ```

---

### Task 5: Upgrade `air_asm` (`.airs`) with `const`, `include`, and line-numbered errors

**Files:**
- Modify: `tools/air_asm/main.blood`
- Create: `tools/air_asm/tests/include_cycle_a.airs`, `tools/air_asm/tests/include_cycle_b.airs` (or run via temp dir in verification)

**Interfaces:**
- Produces:
  - `const NAME = <int>` declarations substituted in instruction operands.
  - `include "relative/path.airs"` expanded inline with active-stack cycle detection.
  - Errors report `<file>:<line>: <message>`.

- [ ] **Step 1: Check `tools/air_asm/main.blood` entry/substitution functions**
  Read lines 150–354 of `tools/air_asm/main.blood`.

- [ ] **Step 2: Add `const`, `include` with cycle detection, and line-numbered error reporting**
  - Track `include_stack: Vec<str>` during expansion; if target path is already on the stack, exit non-zero printing `<file>:<line>: cyclic include`.
  - Parse `const NAME = <signed_int>` into `(const_names, const_vals)` and substitute `NAME` tokens in emitted operands.
  - Prefix error messages with `<file>:<line>:`.

- [ ] **Step 3: Build and verify `air_asm`**
  Run: `cd /home/nickopgs/Projects/Air && make assembler`
  Test assembling a tiny multi-file `.airs` fixture using `const` + `include` and verify with `build/bin/bootstrap check`. Test a cyclic include fixture and verify non-zero exit with `cyclic include`.
  Expected: Both PASS.

- [ ] **Step 4: Commit**
  ```bash
  git add tools/air_asm/main.blood
  git commit -m "feat(air_asm): add const, include with cycle detection, and line-numbered errors"
  ```

---

### Task 6: Sync docs and run full regression check

**Files:**
- Modify: `spec/agent.md`
- Modify: `spec/v0.1.md`
- Modify: `tools/observer/regression.md`

- [ ] **Step 1: Document unified `Y57`/`Y65`, `Y70`–`Y90`, `h`, and `I` in `spec/agent.md`, `spec/v0.1.md`, and `tools/observer/regression.md`**
- [ ] **Step 2: Run full checks**
  Run: `cd /home/nickopgs/Projects/Air && make check smoke`
  Expected: `make check smoke` PASS with exit 0.
- [ ] **Step 3: Commit**
  ```bash
  git add spec/agent.md spec/v0.1.md tools/observer/regression.md
  git commit -m "docs(air): document unified intrinsic table, FnRef, CallIndirect, and OS ops"
  ```
