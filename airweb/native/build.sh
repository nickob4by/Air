#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
air_asm native/static.airs native/static.air
air check native/static.air
air build native/static.air --guard -o "$work/guard"
airv verify native/reference.js "$work/guard" --args 'examples/static.airweb' --bench
node native/reference.js examples/static.airweb > "$work/ref"
"$work/guard" examples/static.airweb > "$work/test"
cmp "$work/ref" "$work/test"
if "$work/guard" examples/counter.airweb 2>/dev/null; then exit 1; fi
air build native/static.air -o native/airweb-static
air check native/gravity.air
air_wasm native/gravity.air -o "$work/g.wasm" --name drop
node -e 'const {drop}=new WebAssembly.Instance(new WebAssembly.Module(require("fs").readFileSync(process.argv[1]))).exports;if(drop(3,2)!==9)process.exit(1)' "$work/g.wasm"
