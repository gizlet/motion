#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mode=${1:-}
if (( $# )); then shift; fi
manifest=gallery/Cargo.toml
case "$mode" in
  run) exec cargo run --locked --manifest-path "$manifest" -- "$@" ;;
  build) exec cargo build --locked --manifest-path "$manifest" "$@" ;;
  test)
    cargo test --locked
    exec cargo test --locked --manifest-path "$manifest" "$@"
    ;;
  web) exec node tools/build-gallery.js --gizlet ;;
  test-web)
    node tools/build-gallery.js --gizlet
    exec node tools/test-web.mjs "$@"
    ;;
  package|check)
    if [[ -z "${PYTHON:-}" ]]; then
      for interpreter in python3 python3.15 python3.14 python3.13 python3.12 python3.11 python; do
        if "$interpreter" -c 'import tomllib' 2>/dev/null; then
          PYTHON=$interpreter
          break
        fi
      done
    fi
    exec "${PYTHON:?Set PYTHON to Python 3.11 or later}" scripts/pack.py "$mode" "$@"
    ;;
  *) echo 'Usage: scripts/dev.sh {run|build|test|web|test-web|package|check} [arguments]' >&2; exit 2 ;;
esac
