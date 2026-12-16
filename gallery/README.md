# Motion gallery

The native Gizlet plays the 31 clips embedded by `motion::Library::builtin()`.
An ink painting of mountains and a lake fills the screen behind the figure
and the 3D pose carousel at the bottom. The gallery is view-only. Use the
separate [web editor](https://gizlet.github.io/motion/) to edit keyframes.

The ink, rig and neon views use the same 21 joint positions. The
camera rotates about the vertical axis. A single clip-wide fit keeps the
scale constant during playback. No network or reference images are needed.

From the repository root, use `./scripts/dev.sh run` on a desktop and
`./scripts/dev.sh test` for the controller and playback tests. The desktop
build needs Rust, a C compiler, CMake and libclang. The `gizlet-os` feature
switches to Runtime 1's raylib and the handheld input backend. Use the
repository's packaging script for the target platform.

## Controls

| Gizlet input | Action |
| --- | --- |
| D-pad left / right | Select the previous or next clip in the carousel |
| D-pad up / down | Switch between basics, arena and still poses |
| A | Pause, resume or replay a finished clip. Advance a still pose |
| B | Save preferences and exit |
| X | Cycle ink, rig and neon views |
| Y | Cycle 1×, ½×, ¼× and 2× playback |
| L1 / R1 | Rotate the camera |
| L2 / R2 | Pause and step 1/60 second |
| Left / right stick | Navigate / rotate |

On a desktop, swipe across the carousel, scroll the wheel over it or click
a miniature to select a clip. Drag on the stage to rotate the camera. Pause
with A and drag the timeline to scrub through a movement. Click the group,
skin or speed to cycle it.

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
`src/landscape.rs` paints the background and `src/art.rs` projects the figure.
`src/carousel.rs` projects the selector onto a perspective arc and handles
wheel, drag and spring motion. `src/main.rs` hosts the window and timeline.
The desktop build uses rayui's embedded fonts. The handheld build uses
Gizlet Sans from the active Runtime via rayui. License texts are in
`notices/` and the repository's `notices/raylib.txt`.
