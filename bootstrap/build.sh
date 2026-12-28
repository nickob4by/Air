#!/bin/sh
set -eu

# Zero-Blood fixed-point bootstrap for Air.
# Requires only: clang, gzip (uses ld.lld if available).

VERIFY=0
for arg in "$@"; do
    case "$arg" in
        --verify) VERIFY=1 ;;
        *) echo "usage: sh bootstrap/build.sh [--verify]" >&2; exit 2 ;;
    esac
done

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SEED="$ROOT/bootstrap/air_stage0.ll.gz"
OUT_DIR="$ROOT/build/bin"
STAGE0="$OUT_DIR/air_stage0"
STAGE1="$OUT_DIR/air_stage1"
TMP_LL="$OUT_DIR/air_stage0.ll"

mkdir -p "$OUT_DIR"

LD_FLAG=""
if command -v ld.lld >/dev/null 2>&1; then
    LD_FLAG="-fuse-ld=lld"
fi

echo "==> [1/2] Building Stage-0 compiler from bootstrap/air_stage0.ll.gz (zero Blood)..."
gzip -dc "$SEED" > "$TMP_LL"
clang -O3 -Wno-override-module -s -ffunction-sections -fdata-sections -Wl,--gc-sections $LD_FLAG -x ir "$TMP_LL" -lm -o "$STAGE0"

echo "==> [2/2] Self-compiling Stage-1 from compiler/air.air..."
"$STAGE0" build "$ROOT/compiler/air.air" -o "$STAGE1"

if [ "$VERIFY" -eq 1 ]; then
    echo "==> [verify] Checking Stage-0 vs Stage-1 LLVM IR fixed point..."
    S1_LL="$OUT_DIR/air_stage1.ll"
    "$STAGE1" ir "$ROOT/compiler/air.air" > "$S1_LL"
    cmp -s "$TMP_LL" "$S1_LL"
    echo "fixed-point OK: Stage-0 IR == Stage-1 IR ($(wc -c < "$S1_LL") bytes)"
    rm -f "$S1_LL"
fi

rm -f "$TMP_LL"
echo "done: $STAGE1"
