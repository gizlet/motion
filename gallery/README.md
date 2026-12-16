# Motion gallery

The native Gizlet plays the 31 clips embedded by `motion::Library::builtin()`.
It uses the same 21 joint positions for the ink, rig and neon views. The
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
| D-pad left / right | Previous or next clip |
| D-pad up / down | Switch between basics, arena and still poses |
| A | Pause, resume or replay a finished clip. Advance a still pose |
| B | Save preferences and exit |
| X | Cycle ink, rig and neon views |
| Y | Cycle 1×, ½×, ¼× and 2× playback |
| L1 / R1 | Rotate the camera |
| L2 / R2 | Pause and step 1/60 second |
| Left / right stick | Navigate / rotate |

On a desktop, click a thumbnail or category, drag the figure to rotate
the view, or drag the time bar to scrub. Click the skin name or speed to
cycle it. The `gizlet-device-input` crate applies the player's input mapping.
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
`src/art.rs` generates the landscape and projects the moving figure.
`src/main.rs` hosts the window and lays out the carousel and timeline.
The desktop build uses rayui's embedded fonts. The handheld build uses
Gizlet Sans from the active Runtime via rayui. License texts are in
`notices/` and the repository's `notices/raylib.txt`.
