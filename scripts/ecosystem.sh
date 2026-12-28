#!/bin/sh
set -eu

# Unified manager for the Air ecosystem at /home/nickopgs/Projects/Air.
# Usage: scripts/ecosystem.sh [status|build|install|update]
# Env:   AIR_CC=<compiler>  (defaults to build/bin/bootstrap, then air)

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="$ROOT/build/bin"
LOCAL_BIN="${XDG_BIN_HOME:-$HOME/.local/bin}"

if [ -n "${AIR_CC:-}" ]; then
    CC="$AIR_CC"
elif [ -x "$BIN/bootstrap" ]; then
    CC="$BIN/bootstrap"
elif [ -x "$BIN/air_stage1" ]; then
    CC="$BIN/air_stage1"
else
    CC="air"
fi

CMD="${1:-status}"

mkdir -p "$BIN" "$LOCAL_BIN"

fmt_size() {
    p="$1"
    if [ -e "$p" ]; then
        awk -v b="$(wc -c < "$p")" 'BEGIN { printf "%.1f KB", b/1024.0 }'
    else
        printf "missing"
    fi
}

check_link() {
    name="$1"
    target="$2"
    link="$LOCAL_BIN/$name"
    if [ -L "$link" ]; then
        dest="$(readlink "$link")"
        printf "  %-14s %-10s -> %s\n" "$name" "$(fmt_size "$link")" "$dest"
    elif [ -e "$link" ]; then
        printf "  %-14s %-10s (copied file; expected %s)\n" "$name" "$(fmt_size "$link")" "$target"
    else
        printf "  %-14s %-10s (not installed; expected %s)\n" "$name" "missing" "$target"
    fi
}

do_status() {
    echo "=== Air Ecosystem ($ROOT) ==="
    echo "Active compiler (AIR_CC): $CC"
    echo ""
    echo "Core & Bootstraps:"
    printf "  %-14s %-10s %s\n" "air (root)"    "$(fmt_size "$ROOT/air")"         "compiler/air.air"
    printf "  %-14s %-10s %s\n" "air_stage1"    "$(fmt_size "$BIN/air_stage1")"  "bootstrap/build.sh (zero-Blood)"
    printf "  %-14s %-10s %s\n" "bootstrap"     "$(fmt_size "$BIN/bootstrap")"   "bootstrap/*.blood (lld + musttail + LCG)"
    printf "  %-14s %-10s %s\n" "air_stage0.gz" "$(fmt_size "$ROOT/bootstrap/air_stage0.ll.gz")" "portable Stage-0 LLVM IR seed"
    echo ""
    echo "Installed in $LOCAL_BIN:"
    check_link "air"          "$ROOT/air"
    check_link "air_wasm"     "$BIN/air_wasm"
    check_link "air_asm"      "$ROOT/air_asm_bin"
    check_link "airv"         "$BIN/airv"
    check_link "air-pressure" "$BIN/air-pressure"
    check_link "psi"          "$BIN/psi"
    check_link "air-browser"  "$ROOT/tools/air-browser/air-browser"
    check_link "air-observe"  "$ROOT/tools/observer/air-observe"
    echo ""
    echo "Apps ($ROOT/apps):"
    for d in "$ROOT/apps"/*; do
        [ -d "$d" ] || continue
        name="$(basename "$d")"
        if [ -f "$ROOT/build/apps/$name" ]; then
            printf "  %-16s %-10s %s\n" "$name" "$(fmt_size "$ROOT/build/apps/$name")" "build/apps/$name"
        elif [ -d "$ROOT/build/apps/$name" ]; then
            printf "  %-16s %-10s %s\n" "$name" "(dir)" "build/apps/$name/"
        else
            printf "  %-16s %-10s %s\n" "$name" "(unbuilt)" "apps/$name/"
        fi
    done
    echo ""
    echo "External Air rewrites:"
    for ext in "$HOME/Projects/PDF-Renamer/air"; do
        if [ -d "$ext" ]; then
            cnt="$(find "$ext" -maxdepth 1 \( -name '*.air' -o -name '*.airs' \) | wc -l)"
            printf "  %-28s %s files\n" "$ext" "$cnt"
        fi
    done
    if [ -f "$HOME/.local/share/applications/airtube-music.desktop" ]; then
        printf "  %-28s %s\n" "airtube-music.desktop" "$HOME/.local/share/applications/airtube-music.desktop"
    fi
}

build_one() {
    name="$1"
    src="$2"
    out="$BIN/$name"
    if [ ! -f "$src" ]; then
        echo "  [skip] $name (missing $src)"
        return 0
    fi
    echo "  [build] $name ($CC)"
    "$CC" build "$src" -o "$out"
    rm -f "$out.ll"
}

do_build() {
    echo "==> Building Air ecosystem tools with: $CC"
    build_one "air_wasm"     "$ROOT/tools/air_wasm.air"
    build_one "airv-core"    "$ROOT/tools/airverything/airverything.air"
    if [ -f "$ROOT/tools/airverything/airv" ]; then
        install -m 755 "$ROOT/tools/airverything/airv" "$BIN/airv"
    fi
    build_one "air-pressure" "$ROOT/tools/air-pressure/air-pressure.air"
    build_one "psi"          "$ROOT/tools/psi/psi.air"
    echo "==> Build complete."
}

link_one() {
    name="$1"
    target="$2"
    if [ ! -x "$target" ]; then
        echo "  [skip] $name (not executable: $target)"
        return 0
    fi
    ln -sf "$target" "$LOCAL_BIN/$name"
    echo "  [link] $LOCAL_BIN/$name -> $target"
}

do_install() {
    echo "==> Updating $LOCAL_BIN symlinks"
    link_one "air_wasm"     "$BIN/air_wasm"
    link_one "airv"         "$BIN/airv"
    link_one "air-pressure" "$BIN/air-pressure"
    link_one "psi"          "$BIN/psi"
    echo "==> Install complete."
}

do_build_apps() {
    echo "==> Building Air apps"
    if [ -x "$ROOT/apps/airtube-music/build.sh" ]; then
        echo "  [build] airtube-music"
        "$ROOT/apps/airtube-music/build.sh"
    fi
    echo "==> App build complete."
}

case "$CMD" in
    status)     do_status ;;
    build)      do_build ;;
    build-apps) do_build_apps ;;
    install)    do_install ;;
    update)     do_build && do_install && echo "" && do_status ;;
    *)
        echo "usage: $0 [status|build|build-apps|install|update]" >&2
        exit 2
        ;;
esac
