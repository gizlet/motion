# Motion gallery

The native Gizlet plays the 31 clips embedded by `motion::Library::builtin()`.
An ink painting of mountains and a lake fills the screen behind the figure
and the 3D pose carousel at the bottom. The gallery is view-only. Use the
separate [web editor](https://gizlet.github.io/motion/) to edit keyframes.

Select a movement to play it on a loop. Still poses hold until you move on.
Each of the nine skins pairs a figure with a landscape. Switch between ink,
rig, neon, chalk, Mech, G1, Tesla and two skeleton studies to see the same
frame and camera angle. The camera orbits the vertical axis and keeps a
constant scale throughout each clip. The gallery works offline.

From the repository root, use `./scripts/dev.sh run` on a desktop and
`./scripts/dev.sh test` for the controller and playback tests. The desktop
build needs Rust, a C compiler, CMake and libclang. The `gizlet-os` feature
switches to Runtime 1's raylib and the handheld input backend. Use the
repository's packaging script for the target platform.

The five 3D models are embedded from `gallery/meshes/`. After editing the
procedural models in Studio, run `npm ci` and `npm run bake:gallery` from the
repository root. `tools/bake-gallery.mjs` writes the static geometry, joint
bindings and material data for Mech, G1, Tesla and the two skeletons.
Include the updated `.bin` files with the source changes. The player still
computes poses and camera views at runtime.

## Controls

| Gizlet input | Action |
| --- | --- |
| D-pad left / right | Select the previous or next clip in the carousel |
| D-pad up / down | Switch between basics, arena and still poses |
| A | Pause, resume, advance a still pose or confirm a skin |
| B | Cancel the picker, or save preferences and exit |
| X | Cycle all nine skins |
| Y | Cycle 1×, ½×, ¼× and 2× playback |
| L1 / R1 | Rotate the camera |
| L2 / R2 | Pause and step 1/60 second |
| Select | Open or close the skin picker |
| Left / right stick | Navigate / rotate |

Use the D-pad to highlight a skin in the picker and A to apply it. You can
also click the skin name at the top right and choose a tile. Click a group,
swipe the carousel, scroll the wheel or click a miniature to select a clip.
Drag the main scene to orbit the figure. A short tap on the scene has the
same effect as A. To inspect a landing, use L2 and R2 to step through it.

The `gizlet-device-input` crate applies the player's input mapping.
When the launcher supplies `GIZLET_SAVE_DIR`, Motion saves the current clip,
skin, rate and camera angle to `gallery.json` on normal exit. Set
`GIZLET_LANG=en` for English. The default is Simplified Chinese.

## Render checks

Use the hidden-window capture mode on a desktop with an OpenGL context.
It draws the clip's preview frame and leaves the profile untouched.

```sh
./scripts/dev.sh run --screenshot run.png base/run ink 640x480
./scripts/dev.sh run --screenshot standing.png base/P008 rig 1024x768
GIZLET_LANG=en ./scripts/dev.sh run --screenshot kick.png fight/kick neon 1280x720
```

`src/state.rs` contains the library, controls and persistence.
`src/landscape.rs` and `src/night.rs` paint the scenes. `src/art.rs` draws
the illustrated figures and `src/models.rs` animates the baked meshes.
`src/carousel.rs` projects the selector onto a perspective arc and handles
wheel, drag and spring motion. `src/main.rs` hosts the window and picker.
The desktop build uses rayui's embedded fonts. The handheld build uses
Gizlet Sans from the active Runtime via rayui. License texts are in
`notices/` and the repository's `notices/raylib.txt`.
