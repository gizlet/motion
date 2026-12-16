# Motion SDK

Motion animates a 21-joint character from [Figure Motion 1](../FORMAT.md) clips. The Rust and JavaScript libraries ship the same 31 actions. They use seconds and metres, with +Y up, +Z forward and +X to the character's left. The host owns input, camera, world movement, physics and game rules.

## JavaScript

Install the ES module from Git with npm. Pin a commit in production.

```sh
npm install git+https://github.com/gizlet/motion.git
```

```js
import { Library } from '@gizlet/motion'

const library = Library.builtin()
const actor = library.actor('base/idle')
actor.setBase('base/run', 0.15)
actor.playOnce('fight/kick', 0.06)
const pose = actor.tick(1 / 60)
console.log(pose[8]) // Left hand, [x, y, z]
```

For a plain browser page, copy [motion.mjs](../docs/motion.mjs) next to your page and import from `./motion.mjs` in a module script served over HTTP. The module includes both packs and works without a DOM, network requests, WebGL or WASM. For a small player with only your own JSON data, import `Player`, `validate` and `sample` from `@gizlet/motion/core`.

### Square illustrations

The optional [ink.mjs](../docs/ink.mjs) module draws the same pose on Canvas 2D. Use `drawSquare` for a still image. The function sizes the canvas and paints its background. Use `drawInkPose` on a separate layer if you want to animate the figure over a cached background.

```js
import { Library, sample } from '@gizlet/motion'
import { drawSquare } from '@gizlet/motion/ink'

const clip = Library.builtin().clip('base/run')
const phase = 0.41
const pose = sample(clip, phase * clip.duration)
const canvas = document.createElement('canvas')
drawSquare(canvas, pose, { size: 1080, yaw: -67, phase })
document.body.append(canvas)
```

Use the angle in degrees and the animation phase as a fraction of the clip. The renderer also accepts `OffscreenCanvas`. See the [gallery](https://gizlet.github.io/motion/) for the interactive viewer.

## Rust

Install the crate from Git in your game's Cargo.toml.

```toml
[dependencies]
motion = { git = "https://github.com/gizlet/motion.git" }
```

```rust
use motion::{Library, MotionError};

fn main() -> Result<(), MotionError> {
    let library = Library::builtin()?;
    let mut actor = library.actor("base/idle")?;
    actor.set_base("base/run", 0.15)?;
    actor.play_once("fight/kick", 0.06)?;
    let pose = actor.tick(1.0 / 60.0);
    println!("Left hand {:?}", pose[8]);
    Ok(())
}
```

The default build runs entirely on the CPU. Create the library once and share it across independent actors. Each actor borrows that library. Register all custom packs before creating actors.

| Cargo feature | Effect |
| --- | --- |
| `builtin` (default) | Embeds the base and fight packs and enables `Library::builtin()` |
| `raylib` | Enables the raylib 6 renderer, projections, picking, attachments and `motion::ffi` |
| `gizlet-os` | Enables `raylib` and uses host-provided raylib symbols on Gizlet OS |

For the desktop [raylib renderer](../raylib/README.md), install CMake, a C compiler and libclang. The game opens the window and calls `motion::draw_3d` on the graphics thread between `BeginMode3D` and `EndMode3D`. The [controls example](../examples/controls.rs) shows the full call order.

```sh
cargo run --locked --features raylib --example controls -- --list
cargo run --locked --features raylib --example controls
```

Use Left and Right to cycle through clips. Hold D to run or L to guard. Press J for a jab, K for a kick and Space to jump. R restarts a clip and Enter pauses. Drag to rotate and press Escape to quit.

## Playback

| JavaScript | Rust | Behaviour |
| --- | --- | --- |
| `new Library()` | `Library::default()` | Start with an empty library |
| `Library.builtin()` | `Library::builtin()?` | Load the two embedded packs |
| `lib.clips()` | `lib.clips()` | Iterate over prefix and clip pairs |
| `lib.actor(id)` | `lib.actor(id)?` | Create a player with its own clock |
| `actor.setBase(id, fade)` | `actor.set_base(id, fade)?` | Set the base without restarting it on repeated input |
| `actor.playOnce(id, fade)` | `actor.play_once(id, fade)?` | Interrupt with a non-looping clip, then return to the latest base |
| `actor.play(id, fade)` | `actor.play(id, fade)?` | Restart the requested clip, holding its last pose when it ends |
| `actor.tick(dt)` | `actor.tick(dt)` | Advance by seconds and return 21 XYZ positions |
| `actor.sample()` | `actor.sample()` | Read the current pose without advancing |
| `actor.clip` | `actor.clip()` | Inspect the active clip |
| `actor.isOneShot()` | `actor.is_one_shot()` | Check if an interruption is in progress |
| `actor.time` | `actor.time()` | Read seconds into the current clip |
| `actor.distance` | `actor.distance()` | Read accumulated travel in metres |

A one-shot may interrupt an earlier one. Its return uses the same fade and a fresh base clock, preserving the part of the tick after the transition. The host can use the change in accumulated distance to move an actor along its facing direction. The fight jump expects vertical travel from the controller. The base jump contains its own lift.

## Action IDs and custom packs

IDs are case-sensitive. Use `base/run` or `fight/kick` to select a built-in action.

| Prefix | Contents |
| --- | --- |
| `base/` | idle, walk, run, squat, jump, wave, routine |
| `base/` | P001 hand on hip, P003 looking back, P026 kneeling, P074 front split, P075 middle split |
| `base/` | P012 side leg raise, P008 standing split, P011 overhead stretch, P038 kneeling backbend, P072 bridge |
| `fight/` | idle, step, guard, jab, cross, kick, upper, sweep, burst, hurt, dodge, jump, ko, victory |

Export JSON from [Studio](https://gizlet.github.io/motion/studio.html) and assign the pack a unique prefix. All packs in one library must share a skeleton and bone lengths. The first slash separates the pack prefix from the original clip ID. A Studio clip named `fight/kick` in a pack registered as `game` resolves to `game/fight/kick`.

```js
const lib = new Library()
lib.addPack('game', JSON.parse(jsonText))
const hero = lib.actor('game/fight/kick')
```

```rust
let mut library = motion::Library::default();
let bytes = std::fs::read("custom.json")?;
library.add_pack("game", motion::Pack::from_slice(&bytes)?)?;
let hero = library.actor("game/fight/kick")?;
```

Use `default-features = false` to omit the embedded packs in Rust. For wrist or ankle targets, see [the CPU API](../rust/README.md).

## Migration and verification

Update existing Git dependencies to `https://github.com/gizlet/motion.git`. The [compatibility crate](../compat/raymotion) keeps the former `raymotion` package and default raylib behaviour available for Git consumers. With a local checkout, legacy path dependencies can point to `compat/raymotion`. To switch to the new root package while keeping legacy Rust imports, use a Cargo alias.

```toml
[dependencies]
raymotion = { package = "motion", git = "https://github.com/gizlet/motion.git", features = ["raylib"] }
```

The JavaScript package retains the previous named motion exports and the `/catalog` subpath. Run `npm ci` and `npm run build` to regenerate the gallery, editor, illustration and SDK. Run `npm test` for JavaScript checks and `npm run test:parity` to compare the standalone ES module against the Rust runtime for all built-ins, including transitions, reverse playback and foot contacts.
