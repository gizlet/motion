#!/usr/bin/env bash
# Capture real, paused gallery frames in the same locale and at the same DPI.
set -euo pipefail
cd "$(dirname "$0")/.."
export GIZLET_LANG=zh-CN
mkdir -p store/screenshots
capture() {
  ./scripts/dev.sh run --screenshot "$PWD/store/screenshots/$1.png" "$2" "$3" 1024x768
}
capture run base/run ink
capture kick fight/kick neon
capture split base/P075 rig
capture mech fight/jab mech
capture g1 base/routine g1
capture tesla base/wave tesla
capture male base/P011 male
capture female base/P012 female
