# Y57 verification and lowering mismatch

## Status: Resolved in `bootstrap` (2026-12-29)

`Y57(host:p, port:i)->i` is now reserved for `tcp_connect`, and `v8f32_splat(x:e)->V` moved to **`Y65`** in `bootstrap/verify.blood`, `bootstrap/codegen_llvm.blood`, and `apps/air_ocr/*.air`. Calling `Y57` with a single float now fails verification with `E06` before LLVM IR emission.

*(Original note below preserved for history.)*

The two compilers give Y57 different meanings. The bootstrap compiler uses it to splat a float into a vector. The self-hosted compiler with network support uses it for TCP connect. A one-argument call with a float can expose a verifier and emitter mismatch without making a network connection.

Run from the repository root with the self-hosted compiler on PATH and a built bootstrap.

```sh
mkdir -p build
printf '%s' 'A1Fie:Be:Y57(0);ki0;R2' > build/y57-probe.air
air check build/y57-probe.air
air ir build/y57-probe.air --raw | clang -x ir -c -o /dev/null -
build/bin/bootstrap check build/y57-probe.air
build/bin/bootstrap ir build/y57-probe.air --raw | clang -x ir -c -o /dev/null -
```

A correct verifier should reject unsupported signatures before lowering. For supported signatures, Clang should accept the emitted module. No binary is linked or executed. See the live report for current verdicts.
