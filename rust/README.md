# Figure Motion for Rust

Use this crate to play a Figure Motion 1 skeleton in an existing game loop. Each sample returns 21 world-space positions in metres as `[[f64; 3]; 21]`. The axes are right-handed. +Y is up, +Z is forward, and +X is the character's left.

The CPU library uses Rust 2021, Serde, and serde_json. A loaded pack owns its validated data, so the source file and its JSON buffer may be released. Sampling, blending and playback use fixed-size values with no heap allocations per tick. The separate [raylib adapter](../raylib/README.md) handles drawing and picking.

## Run the sample

Run these commands from the `rust` directory with a current stable Rust toolchain.

```sh
cargo test
cargo run --quiet --example sample -- examples/two-clips.json wave 0.5
cargo run --quiet --example sample -- ../data/motions.json walk -0.2
```

The arguments are a pack path, clip ID and time in seconds. Standard output contains one JSON array with 21 rows of three coordinates. Invalid input or an unknown ID exits with a diagnostic on standard error. [The small example pack](examples/two-clips.json) is self-contained.

## Integrate playback

Add the dependency to the host game's Cargo manifest and adjust the path to the local checkout.

```toml
[dependencies]
figure-motion = { path = "../rust" }
```

Load the pack once. Resolve clip IDs outside the hot loop and keep a player per actor. The pack must outlive the player.

```rust
use figure_motion::{Pack, Player, Pose};

fn animate(bytes: &[u8]) -> Result<(), Box<dyn std::error::Error>> {
    let pack = Pack::from_slice(bytes)?;
    let rest = pack.clip("rest").ok_or("missing rest")?;
    let wave = pack.clip("wave").ok_or("missing wave")?;
    let mut player = Player::new(rest);
    player.play(wave, 0.16);

    let frame: Pose = player.tick(1.0 / 60.0);
    let left_hand = frame[8];
    let preview = rest.blend(0.0, wave, 0.5, 0.25);
    assert_eq!(preview.len(), 21);
    assert!(left_hand[1].is_finite());
    Ok(())
}
fn main() {
    animate(include_bytes!("../examples/two-clips.json")).unwrap();
}
```

- `Clip::sample(time)` takes an absolute time. Loops wrap in both directions. One-shots clamp and hold their last key.
- `source.blend(t1, target, t2, weight)` runs independent clocks and solves the result on the source rig. For consistent transitions, choose both clips from the same pack.
- `Player::play(clip, seconds)` fades from the current unsolved state with smoothstep easing. An interrupted fade starts from the pose visible at that instant.
- `Player::advance(dt)` changes time without solving. `sample()` returns the current pose. `tick(dt)` performs both. Negative deltas play backwards.
- `Player::distance()` accumulates signed metres from the optional clip speed, including full loop cycles. The host can apply this displacement to the actor. `seek(time)` ends a fade without adding travel.

## File map and validation

[FORMAT.md](../FORMAT.md) documents the rig and JSON keys. `src/load.rs` validates input and normalizes directions. `src/math.rs` interpolates rotations on the unit sphere. `src/solve.rs` applies fixed-length forward kinematics and two-bone ankle constraints after blending. `src/lib.rs` exposes the clip and player API.

`tests/playback.rs` covers malformed packs, looping, fractional contacts, opposite vectors, unreachable targets, travel and interrupted transitions. `tests/allocations.rs` counts allocations during a sequence of samples, blends and transitions.

## Live hand and foot targets

After sampling a pose, call `pack.reach(&mut pose, Limb::RightArm, wrist, Some(pole))`. Use LeftArm or RightArm for wrists and LeftLeg or RightLeg for ankles. Coordinates are actor-relative and the pole is a direction, not a target point. Passing None keeps the sampled joint's bend plane when possible. The hand or toe moves along with the target without changing the length of the chain. An out-of-range target produces a clamped pose and returns false. Non-finite or invalid coordinates are rejected without changing the pose.
