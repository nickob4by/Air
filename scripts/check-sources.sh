#!/usr/bin/env bash
set -eu
compiler=$1
shift
failed=0
for path in "$@"; do
  if ! diagnostic=$("$compiler" check "$path" 2>&1); then
    printf '%s  %s\n' "$path" "$diagnostic" >&2
    failed=$((failed+1))
  fi
done
printf '%d of %d Air files passed\n' "$(($#-failed))" "$#"
test "$failed" -eq 0
