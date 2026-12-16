# Motion

[Gizlet Store](https://gizlet.io/github.com/gizlet/motion) · [Open Motion](https://gizlet.github.io/motion/) · [Start with joint controls](https://gizlet.github.io/motion/studio.html) · [Rust and JavaScript SDKs](sdk/README.md) · [Animation format](FORMAT.md) · [GLB export](GLB.md)

Motion is a 3D motion gallery, browser editor and animation toolkit for games. Rust and JavaScript share the same clips and joint order. Its shared skeleton has 21 joints, fixed bone lengths and wrist and ankle IK. The SDK includes 7 basic clips, 14 arena clips and 10 static poses. Studio adds 24 original figure studies for a total of 55 clips, including 34 still poses.

## Workspace

Choose a thumbnail, orbit the figure by dragging, then pause or step through the motion.
**编辑姿势** pauses the current frame and reveals joint handles on the same canvas.
You can also double-click a joint on a paused figure. Select a handle, adjust the
coordinates or drag it, then use **记录当前帧** to update the timeline. **收起编辑**
hides the tools and keeps the draft, camera, speed, selection and undo history.
The phone layout places the inspector below the transport controls.

**导出** saves the active clip, the full JSON pack, a GLB or a square PNG.
**1:1** renders a clean 1080 × 1080 frame. Use **图谱** to open the reference
atlas and **返回画布** to return. Export changes before leaving the page.

Both URLs run the same self-contained application. The legacy `studio.html`
entry starts with its inspector open. Query parameters include `pose`, `skin`,
`at` (seconds), `yaw` (degrees) and `edit=1` or `edit=0`.
Canvas 2D draws the ink illustration and Three.js renders the 3D models.
The public web app works without a WebAssembly runtime.

The [Gizlet gallery](GIZLET.md) targets Gizlet OS, Windows x64, macOS on Apple
silicon and Intel, and the gizlet.io player. These packages focus on 31 motions,
with ink, rig and neon views. Turn the 3D pose carousel by swiping across the
miniatures, scrolling the wheel or clicking a figure. Drag on the main scene
to orbit the camera. The D-pad changes clips and groups, A toggles
playback or advances a still, X switches skins, Y changes speed, L1/R1 orbit,
and L2/R2 step through frames. B exits the native app or resets the web view.
Default desktop mappings include arrows, Space (A), Backspace (B), I (X), U (Y),
Q/E (orbit) and Z/C (step). Use the host settings to change the mapping.

## Controls

Choose a skin with the portrait button in the lower left of the viewport, including on a phone or in focus mode. A skin change preserves the pose, playhead, camera and edits. Studio remembers your selection in this browser.

| Shortcut | Skin | Character |
| --- | --- | --- |
| 1 | [水墨 · Ink](https://gizlet.github.io/motion/studio.html?skin=ink) | Dry brush strokes and a flowing red headband against a paper landscape |
| 2 | [极简 · Chalk](https://gizlet.github.io/motion/studio.html?skin=chalk) | White lines, dot eyes and a small gold crown |
| 3 | [霓虹 · Neon](https://gizlet.github.io/motion/studio.html?skin=neon) | A luminous ring and cyan-to-violet strokes |
| 4 | [夜隼 · Falcon](https://gizlet.github.io/motion/studio.html?skin=robot) | Articulated plates, a luminous visor and twin exhaust trails. Also available in [polar white](https://gizlet.github.io/motion/studio.html?skin=robot&finish=pearl), [onyx](https://gizlet.github.io/motion/studio.html?skin=robot&finish=onyx) and [orange](https://gizlet.github.io/motion/studio.html?skin=robot&finish=orange) |
| 5 | [骨架 · Rig](https://gizlet.github.io/motion/studio.html?skin=bones) | Colour-coded joints for checking left and right |
| 6 | [G1](https://gizlet.github.io/motion/studio.html?skin=unitree) | Silver shell, dark sensor panel and exposed joints, inspired by the [Unitree G1](https://www.unitree.com/g1/) |
| 7 | [Optimus](https://gizlet.github.io/motion/studio.html?skin=optimus) | White body and wraparound visor, inspired by [Tesla Optimus](https://www.tesla.com/AI) |
| 8 | [男骨 · Male](https://gizlet.github.io/motion/studio.html?skin=anatomy) | Male drawing skeleton |
| 9 | [女骨 · Female](https://gizlet.github.io/motion/studio.html?skin=anatomy-female) | Female drawing skeleton |

The two industrial robot studies are unofficial, independently modelled interpretations fitted to the shared human rig. They do not reproduce the machines' kinematics or physical dimensions.

**GLB** exports every clip with a skinned 3D version of the selected character. The bare rig exports the polar white mech. Backgrounds, dry brush texture, glow, trails and flutter are preview effects. **导出 → 全部动作** saves editable motion JSON independent of appearance.

Select a motion from the bottom filmstrip. Drag the background to orbit. Zoom with the wheel or use the camera presets to compare angles. Drag a joint to pose the character or adjust the X, Y and Z controls.

- Space toggles playback. Left and Right step by 1/60 second. Click a diamond to seek to a key.
- K records a keyframe. Changing the playhead, switching clips, starting playback or exporting captures a pending 3D edit. Undo with Ctrl or Command + Z.
- Use the pencil beside the motion name to assign a game-facing ID. Export the JSON before leaving the page. Loading a motion pack replaces the active clips.
- Open [定姿](https://gizlet.github.io/motion/studio.html?skin=ink&poses=1) for a pose grid. Choose a group, browse with Up and Down, or shuffle the filtered results. Links accept a pose ID such as [study/dance/swan](https://gizlet.github.io/motion/studio.html?skin=ink&pose=study/dance/swan).
- The atlas offers five projections for each of the 55 included motions. It also accepts a local landmark JSON file or a previous self-contained atlas HTML. Match local PNG or WebP references by file name. Save corrected 2D landmarks separately. The browser processes inputs locally and does not send them to a server.

When a local atlas uses the naming pattern `set_P001_front`, Studio groups its front, diagonal, side, high and low views into single-frame clips. These entries are marked 推算. Check occluded limbs, depth and the A/B assignments for pairs. Upper-body references use a neutral stance below the waist. Importing an atlas adds new clip IDs without replacing edited clips. Motion exports include these derived 3D poses and omit photos and 2D landmarks.

All skins use the same Three.js camera and 3D pose. The stick figures and rig render with Canvas 2D. The mech, industrial robots and skeleton model require WebGL 2. Head facing is estimated from shoulder and neck directions. Depth reconstructed from a single drawing needs review.

### Studying the skeleton

Press **8** for the [male](https://gizlet.github.io/motion/studio.html?skin=anatomy) or **9** for the [female](https://gizlet.github.io/motion/studio.html?skin=anatomy-female) skeleton to switch profiles and **并排** to compare. The left panel shows the male study and the right shows the female study. Click the model or its label to select which skeleton to edit and export. Both follow the same playhead, camera and joint directions.

These are two illustrative adult builds at the same rig height. The rib cage, shoulder girdle, pelvis, skull and limb thickness vary independently. Shoulder joint spacing is 368 mm and 330 mm respectively on the default rig. Hip socket spacing, limb lengths and foot pins stay fixed. Motion JSON retains the original rig. GLB bakes the selected proportions.

The skeleton selector frames the whole body, [skull](https://gizlet.github.io/motion/studio.html?skin=anatomy&part=skull), [rib cage](https://gizlet.github.io/motion/studio.html?skin=anatomy&part=chest), [pelvis](https://gizlet.github.io/motion/studio.html?skin=anatomy&part=pelvis), hand or foot. Orbit by dragging and use **控制点** to overlay the 21 animation controls. Press **5** for the simple colour-coded rig on its own.

The bones are modelled procedurally around a fixed drawing rig. The spine bends across a few control regions. Teeth, individual ribs, fingers and toes move with their parent segments. Overlap can occur in extreme poses. Use this model for drawing and motion studies. It is not a clinical or biomechanical model.

## Add Motion to a game

Install directly from Git. The default Rust SDK only needs a Rust toolchain.
Enable the optional `raylib` feature for drawing with raylib 6.

```toml
[dependencies]
motion = { git = "https://github.com/gizlet/motion.git" }
```

```rust
fn main() -> Result<(), motion::MotionError> {
    let library = motion::Library::builtin()?;
    let mut actor = library.actor("base/idle")?;
    actor.set_base("base/run", 0.15)?;
    actor.play_once("fight/kick", 0.06)?;
    let pose = actor.tick(1.0 / 60.0);
    println!("{:?}", pose[8]);
    Ok(())
}
```

For JavaScript, run `npm install git+https://github.com/gizlet/motion.git` or
import the standalone [ES module](https://gizlet.github.io/motion/motion.mjs).
Canvas drawing lives in [ink.mjs](https://gizlet.github.io/motion/ink.mjs).

```js
import { Library } from '@gizlet/motion'
const actor = Library.builtin().actor('base/idle')
actor.setBase('base/run', 0.15)
actor.playOnce('fight/kick', 0.06)
const pose = actor.tick(1 / 60)
console.log(pose[8])
```

See [SDK setup and migration](sdk/README.md) for custom animation packs, a
standalone square illustration example and the legacy `raymotion` entry point.

The bundled packs use prefixes such as `base/run` and `fight/kick`. Studio exports a single editable JSON pack. Register it with `Library::add_pack` under a fresh prefix such as `game`. A clip with ID `run` then resolves to `game/run`, and a clip with ID `fight/kick` resolves to `game/fight/kick`.

See [examples/controls.rs](examples/controls.rs) for the window, controls and rendering loop. The [renderer](raylib/README.md) supports native 2D and 3D drawing, picking, joint projections and prop attachments. The [core](rust/README.md) works without a graphics context.

## Develop

Use Node.js 22.12+ and stable Rust 1.88+. The optional raylib builds require CMake, a C compiler and libclang.

```sh
npm ci
npm test
npm run build
npm run glb
npm run test:parity
cargo test --locked
cargo test --locked --features raylib
cargo test --locked --manifest-path rust/Cargo.toml
cargo test --locked --manifest-path raylib/Cargo.toml
cargo run --locked --features raylib --example controls
cargo run --locked --features raylib --example controls -- --list
```

Open `docs/index.html` to view or edit. With Playwright available, run `node tools/test-workspace.cjs` to verify the single-page editing flow on desktop and mobile. The generated files under `docs/` belong in version control. GitHub Pages serves the checked-in `docs` directory from main. Rebuild it after changes to the editor or its animation packs. The public build uses `data/motions.json`, `data/fight.json` and `src/studies.js`. It does not need any image files. Keep personal reference libraries outside this repository.

Use `node tools/export-glb.js my-pack.json actor.glb` to export a motion pack with the polar white mech and baked animation. The Studio preview and GLB exporter use the same armour geometry and joint transforms. Select a finish in Studio to export a different colour scheme. The emission is stored in the model. The halo and moving exhaust are drawn in Studio.

Three.js and raylib notices are in [notices](notices/).
