# RayMotion

[Open RayMotion Studio](https://gizlet.github.io/raymotion/) · [Rust SDK guide](sdk/README.md) · [Animation format](FORMAT.md) · [GLB export](GLB.md)

RayMotion is a browser editor and a Rust animation runtime for games. Its shared skeleton has 21 joints, fixed bone lengths and wrist and ankle IK. The included library contains 7 basic clips, 14 arena clips and 10 static poses.

## Studio

The **GLB** button exports all clips as a skinned, animated character in the selected finish. The **导出动作包** button saves editable JSON. The bare-skeleton view exports the default pearl model. The moving scarf is a Studio preview effect.

Select a motion in the left panel. Drag the background to orbit. Use the wheel to zoom or the camera presets to compare angles. Select a joint and drag it, or adjust the X, Y and Z controls. Switch between three runner finishes and the bare skeleton without changing the animation.

- Space toggles playback. Left and Right step by 1/60 second. Click a diamond to seek to a key.
- K records a keyframe. Changing the playhead, switching clips, starting playback or exporting captures a pending 3D edit. Undo with Ctrl or Command + Z.
- Use the pencil beside the motion name to assign a game-facing ID. Export the JSON before leaving the page. Loading a motion pack replaces the active clips.
- The atlas offers five projections for each of the 31 included motions. It also accepts a local landmark JSON file or a previous self-contained atlas HTML. Match local PNG or WebP references by file name. Save corrected 2D landmarks separately. The browser processes inputs locally and does not send them to a server.

The editor uses WebGL 2 and Three.js. The runner is a visual aid. The exported JSON stores the pose data independently of its appearance. Head facing is estimated from shoulder and neck directions. Depth reconstructed from a single drawing needs review.

## Add RayMotion to a game

With Rust, a C compiler, CMake and libclang installed, add this repository to your Cargo project.

```toml
[dependencies]
raymotion = { git = "https://github.com/gizlet/raymotion.git" }
```

```rust
use raymotion::{Library, MotionError, Transform};

fn main() -> Result<(), MotionError> {
    let library = Library::builtin()?;
    let mut actor = library.actor("base/idle")?;
    actor.set_base("base/run", 0.15)?;
    actor.play_once("fight/kick", 0.06)?;
    let pose = actor.tick(1.0 / 60.0);
    let world = raymotion::world_pose(&pose, Transform::default());
    println!("{:?}", world[8]);
    Ok(())
}
```

The bundled packs use prefixes such as `base/run` and `fight/kick`. Studio exports a single editable JSON pack. Register it with `Library::add_pack` under a fresh prefix such as `game`. A clip with ID `run` then resolves to `game/run`, and a clip with ID `fight/kick` resolves to `game/fight/kick`.

See [examples/controls.rs](examples/controls.rs) for the window, controls and rendering loop. The [renderer](raylib/README.md) supports native 2D and 3D drawing, picking, joint projections and prop attachments. The [core](rust/README.md) works without a graphics context.

## Develop

```sh
npm ci
npm test
npm run build
npm run glb
cargo test --locked
cargo test --locked --manifest-path rust/Cargo.toml
cargo test --locked --manifest-path raylib/Cargo.toml
cargo run --locked --example controls
cargo run --locked --example controls -- --list
```

Open `docs/index.html` directly in a browser. GitHub Pages serves the checked-in `docs` directory from main. Rebuild it after changes to the editor or its animation packs. The public build uses only `data/motions.json` and `data/fight.json`. It does not need any image files. Keep personal reference libraries outside this repository.

Use `node tools/export-glb.js my-pack.json actor.glb` to export a motion pack with a skinned runner and baked animation. The browser version uses a more detailed model and a procedural scarf. Native and GLB renderers share the skeleton, with their own geometry budgets.

Three.js and raylib notices are in [notices](notices/).
