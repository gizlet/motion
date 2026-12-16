# Motion gallery

Motion is a foreground Gizlet app for studying movement on a 21-joint rig. The native viewer in `gallery/` and the browser package use the same seven basic clips, fourteen combat clips and ten held poses. Both are view-only. Use the separate [web editor](https://gizlet.github.io/motion/) to adjust joints and record keyframes.

On first launch, the gallery opens `base/run` against a full-screen ink landscape of mountains and a lake. A 3D carousel of miniature poses runs along the bottom of the scene. Every movement loops automatically, even if the source clip plays only once in a game. A still pose holds until you choose another.

The nine skins include ink, rig, neon, chalk, Mech, G1, Tesla and two skeleton studies. To compare silhouettes, pause a clip and switch skins. The pose, camera angle and speed stay in place.

The native viewer works offline after installation and restores the last clip, skin, view angle and speed from `GIZLET_SAVE_DIR/gallery.json` when launched with a profile. Set `GIZLET_LANG=en` for English or `GIZLET_LANG=zh-CN` for Simplified Chinese in the native viewer.

## Controls

The app uses [gizlet/device-input](https://github.com/gizlet/device-input) in the native gallery and the web player. The host applies the user's controller mapping.

| Input | Action |
| --- | --- |
| D-pad left / right | Select the previous or next motion in the carousel |
| D-pad up / down | Select a group |
| A | Pause, resume or advance a held pose. Confirm a skin in the picker |
| B | Close the picker, exit the native viewer or reset the web view |
| X | Cycle all nine skins |
| Y | Cycle playback speed between 1×, 0.5×, 0.25× and 2× |
| Select | Open or close the skin picker |
| L1 / R1 | Orbit left / right |
| L2 / R2 | Pause and step through the animation in 1/60 s increments |

Swipe across the carousel, scroll the wheel over it or click a miniature to choose a motion. Drag on the stage to orbit the figure. Tap the skin name in the top right to open the picker. Use the D-pad and A to choose a skin, or click a tile. In the native viewer you can tap the main scene to pause or resume. The controls along the bottom are clickable in both viewers.

## Native development

Use Bash, stable Rust 1.88+, CMake, libclang and a C compiler. On macOS install the Xcode command line tools. On Windows run the scripts from Git Bash with the MSVC C++ tools and LLVM installed. Set `LIBCLANG_PATH` to the LLVM bin directory if needed.

```sh
./scripts/dev.sh build
./scripts/dev.sh test
./scripts/dev.sh run
./scripts/dev.sh run --screenshot "$PWD/preview.png" fight/kick neon 640x480
```

The native dependencies live in `gallery/Cargo.toml` so a game can use the root Rust SDK without graphics or input dependencies. Desktop builds use bundled raylib. The handheld links Gizlet Runtime 1 and reads evdev through the mapped input crate.

### Updating the native models

The checked-in files in `gallery/meshes/` let the native app build without Node.js. After changing the procedural models in Studio, run `npm ci` and `npm run bake:gallery` from the repository root. The bake writes five meshes with joint bindings and material data. Include the resulting binaries with the model changes. The native player animates them from the shared 21-joint motion data.

## Browser player

Use Node.js with npm. Build the main pages before packaging if the source animation data changes. The package entry is HTML with JavaScript, Canvas and WebGL. Gizlet uses the target label `wasm32-unknown-emscripten` for browser packages. The viewer needs no WebAssembly binary or Emscripten toolchain.

```sh
npm ci
npm run build
./scripts/dev.sh web
# Point to a local checkout of gizlet/device-input.
export GIZLET_INPUT_WEB=/path/to/device-input/web/src
# Make Playwright available to Node and install its Chromium, or use CHROME_CHANNEL=chrome.
./scripts/dev.sh test-web
```

WebGL 2 renders the three mechanical figures and two skeleton studies. Canvas 2D renders ink, rig, neon and chalk. The browser player saves favorites and remembers the last clip, skin, camera and speed through the host storage API.

The browser test serves `dist/web/` with the real input bridge at `/sdk/input/1.js`. It exercises both a standalone page and a sandboxed host under a prefixed path. The separate web editor opens from `docs/index.html`.

## Build local cartridges

Use Python 3.11+ with `tomllib`. Set `PYTHON` to a suitable interpreter when needed. Install each Rust target with `rustup target add TARGET`. Run only the relevant commands for your build host.

```sh
# Gizlet OS (ARM64). Install Zig and build the Runtime 1 library in gizlet/os
# with bazel build --config=r36s //runtime:raylib.
export GIZLET_RAYLIB_LIB=/path/to/directory/containing/libraylib.so
./scripts/dev.sh package

# macOS, with both Apple silicon and Intel Rust targets
./scripts/dev.sh package aarch64-apple-darwin x86_64-apple-darwin

# Windows x64 on Windows with Visual Studio C++ and LLVM
./scripts/dev.sh package x86_64-pc-windows-msvc

# Browser package on any build host with the JS prerequisites
./scripts/dev.sh package wasm32-unknown-emscripten

# Check every local package at the current version
./scripts/dev.sh check
```

Cross-building Windows from another OS requires a configured MSVC cross environment including a Windows SDK, CRT, clang-cl, Ninja, bindgen headers, linker search paths, `CARGO_TARGET_X86_64_PC_WINDOWS_MSVC_LINKER` and `CMAKE_TOOLCHAIN_FILE_x86_64_pc_windows_msvc`. The packer wraps the provided CMake toolchain to link the static CRT.

Each package under `dist/` contains the entry, icon, license notices, a manifest from `gizlet.toml` and SHA-256 checksums. The packer checks the manifest, target format and checksums before replacing a package. The commands build locally and never upload. Confirm launch, controls, saving and exit on the destination system separately. The initial distribution was smoke-tested on macOS with Apple silicon and Rosetta. Windows x64 and Gizlet OS packages were cross-compiled and require on-device testing.

## Artwork

Run `node store/art.mjs` with Playwright and Chrome to regenerate the original icon, cover and translucent cartridge pattern. The cover samples the gallery's runner and shares the ink brush and mountain renderer. Run `./store/screenshots.sh` from a desktop with a graphics context to regenerate eight 1024×768 native screenshots. The viewer uses the fonts and dependencies credited in `gallery/notices/` and `notices/`.

## GitHub releases

[Motion on the Gizlet Store](https://gizlet.io/github.com/gizlet/motion) uses
the GitHub release channel for `io.gizlet.motion`. The [Store workflow](.github/workflows/store-ci.yml)
builds and verifies the five target packages. The version action stamps each
build on the runner. Keep the top-level version in `gizlet.toml` free of suffixes.

* Pull requests build and test without publishing.
* Every push to main publishes a development version with a run-number suffix.
* A matching `v<version>` tag on the tested main commit publishes the stable
  release. Verify readiness and the default install responses for all targets
  before raising the manifest version for the next cycle.

The shared Store job uses GitHub Actions OIDC. The editor at
[GitHub Pages](https://gizlet.github.io/motion/) remains available independently.
