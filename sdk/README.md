# RayMotion

RayMotion is a local Rust library for 21-joint characters. It re-exports the CPU runtime and the raylib 6 renderer. Existing users can keep depending on the two lower-level crates. This package has no separate server, API token or registry requirement.

## Run the example

From the directory containing the RayMotion Cargo.toml, run these commands with a recent stable Rust toolchain, CMake, a C compiler and libclang. Cargo may download dependencies on the first build.

```sh
cargo run --locked --example controls
cargo run --locked --example controls -- --list
```

The example starts in a fighting stance. Use Left and Right to cycle all 31 entries. Hold D to run or L to guard. Press J for a jab, K for a kick or Space to jump. Release a held key to return to the selected base. Use R to replay a non-looping clip, Enter to pause, drag to rotate and Escape to quit.

## Install in a Rust game

Extract the SDK so the game's Cargo.toml and the raymotion directory are siblings. Keep the nested rust and raylib directories in place. Add one dependency.

```toml
[dependencies]
raymotion = { path = "raymotion" }
```

The package exposes the raylib C bindings as `raymotion::ffi`. The host controls initialization, input and drawing. Keep the library alive for all of its actors. A game can share a library across many characters with independent players.

```rust
fn main() -> Result<(), raymotion::MotionError> {
    let motions = raymotion::Library::builtin()?;
    let mut hero = motions.actor("fight/idle")?;
    hero.play_once("fight/kick", 0.06)?;
    let pose = hero.tick(1.0 / 60.0);
    let world = raymotion::world_pose(&pose, raymotion::Transform::default());
    println!("Left hand {:?}", world[8]);
    Ok(())
}
```

To draw, call `unsafe { raymotion::draw_3d(&world, &style) }` between raylib's BeginMode3D and EndMode3D on the graphics thread. Initialize `style` with `raymotion::Style::default()`. Use the complete windowed example at [examples/controls.rs](../examples/controls.rs) for the call order.

| API | When to use it |
| --- | --- |
| `Library::builtin()` | Load both embedded packs once |
| `lib.clips()` | Enumerate prefix and clip, then inspect id, name, duration, key count and loop mode |
| `lib.actor("base/idle")` | Create one playback state per character |
| `actor.set_base("base/run", 0.15)` | Update the desired base while a button is held. Repeating the same selection preserves its clock |
| `actor.play_once("fight/jab", 0.04)` | Trigger a non-looping action once per press. Return to the latest base with a fresh clock and the same fade |
| `actor.play("base/P075", 0.2)` | Immediately replace the current action and hold the pose. Repeating play restarts the clock |
| `actor.tick(dt)` | Advance by seconds and return all 21 positions in metres |
| `actor.sample()` | Read the current pose without advancing time |
| `lib.clip("fight/kick")?.sample(0.26)` | Inspect a specific instant |
| `lib.pack("base").unwrap().reach(...)` | Set a wrist or ankle target relative to the actor |
| `world_pose`, `project_2d`, `draw_2d`, `draw_3d` | Apply a transform and display the debug skeleton |
| `bone_matrix`, `pick_joint`, `pick_ray` | Attach a prop or pick a joint |

For a moving game actor, use the change in `actor.distance()` each tick along the direction the character faces, or provide your own controller. The clips are authored in place. The host interprets input, applies world travel, enforces action priority, detects hits and owns physics. The fight jump expects vertical travel from the game controller. The base jump already includes lift. A new one-shot interrupts the old one. Check `is_one_shot()` before accepting input if the move should complete first. Playing a KO with `play` holds the final pose. Playing a KO with `play_once` returns to the base.

## Actions

Use the prefix before each identifier. Identifiers are case-sensitive. The two packs have distinct idle and jump clips.

| Prefix | Contents |
| --- | --- |
| base/ | idle, walk, run, squat, jump, wave, routine |
| base/ | P001 hand on hip, P003 looking back, P026 kneeling, P074 front split, P075 middle split |
| base/ | P012 side leg raise, P008 standing split, P011 overhead stretch, P038 kneeling backbend, P072 bridge |
| fight/ | idle, step, guard, jab, cross, kick, upper, sweep, burst, hurt, dodge, jump, ko, victory |

## Your own pack

Load JSON exported by the offline editor before creating actors.

```rust
let mut library = raymotion::Library::builtin()?;
let bytes = std::fs::read("custom.json")?;
library.add_pack("mine", raymotion::Pack::from_slice(&bytes)?)?;
let hero = library.actor("mine/custom-01")?;
```

Use the actual ID in the exported JSON. Clip IDs may repeat across packs. Each prefix is unique and the bone lengths must match. Use `default-features = false` and `Library::default()` to ship only your own data. The optional gizlet-os feature leaves raylib linking to the host. The SDK targets Rust. A project using a different language can use the separately exported GLB without the Rust API.

For more examples see the [CPU runtime](../rust/README.md), [raylib adapter](../raylib/README.md) and [JSON specification](../FORMAT.md). The lightweight SDK contains only the runtime, sample and action data. Line-art references and model weights are not required.
