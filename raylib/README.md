# Figure Motion for raylib

This Rust crate draws 3D and 2D stick figures, projects joints, picks body points and attaches props to bones. It re-exports the [CPU playback API](../rust/README.md) and exposes `raylib_sys` as `ffi`. The game owns the window, render thread, camera, input and frame timing.

## Build

Use Rust 1.88 or newer. Desktop builds use raylib-sys 6.0 with its bundled C library, CMake, a C compiler and libclang for binding generation. The two local crates must keep their sibling layout.

```toml
[dependencies]
figure-motion-raylib = { path = "../raylib" }
```

Run checks from the `raylib` directory. The tests use CPU geometry and require no open window.

```sh
cargo test
cargo check --features gizlet-os
```

For a Gizlet OS host, enable the `gizlet-os` feature in the dependency entry. It selects `raylib-sys/nobuild`, skipping the bundled desktop raylib build. Supply compatible raylib and rlgl symbols and the library search path through the host toolchain. A successful Cargo check verifies the Rust API. A device run still requires the host libraries and a graphics context.

## Draw and pick

Load a pack and keep a `Player` as described in the [playback guide](../rust/README.md). Call the following inside the host's drawing pass on the graphics thread. Supply logical viewport dimensions in the same coordinate system as the mouse.

```rust,no_run
use figure_motion_raylib::{self as fm, ffi};

unsafe fn render_actor(
    player: &mut fm::Player<'_>,
    dt: f64,
    camera: ffi::Camera3D,
    mouse: ffi::Vector2,
    width: i32,
    height: i32,
) -> Option<usize> {
    let transform = fm::Transform { yaw: 0.35, ..Default::default() };
    let pose = player.tick(dt);
    let world = fm::world_pose(&pose, transform);
    let style = fm::Style {
        left: ffi::Color::new(45, 182, 177, 255),
        right: ffi::Color::new(239, 121, 84, 255),
        size: transform.scale,
        ..Default::default()
    };

    // The caller owns the current frame between BeginDrawing and EndDrawing.
    unsafe {
        ffi::BeginMode3D(camera);
        fm::draw_3d(&world, &style);
        ffi::EndMode3D();
    }
    let screen = fm::project_camera(&world, camera, width, height);
    fm::pick_joint(&screen, mouse, 14.0)
}
```

`Transform` applies a uniform scale, yaw in radians about +Y and a world-space translation. Set `Style::size` to the same scale for proportional thickness. The default runner wears pearl-white armour over a navy suit. Use `core` for the chest and trim, `joint` for the undersuit, `head` for the helmet shell and `hands` and `feet` for gloves and footwear. The anatomical `left` and `right` colours mark forearms, shins, ear badges and soles. The dark visor and cyan eyes stay legible across palettes.

The 3D helmet follows the neck-to-head direction for tilt and derives its facing from the shoulders and hips. The 21 joint positions contain no independent head twist. The 2D view draws a front-facing visor because the planar projection loses depth.

`pick_joint` returns a joint index in `JOINT_NAMES`. For depth-sensitive picking, use `pick_ray(&world, ray, radius)` with a world-space radius.

For a side panel or planar game, project onto XY with an explicit origin in pixels and a scale in pixels per metre. Use this function in a 2D pass outside `BeginMode3D`.

```rust,no_run
use figure_motion_raylib::{self as fm, ffi};

unsafe fn draw_preview(world: &fm::WorldPose, style: &fm::Style) {
    let origin = ffi::Vector2 { x: 320.0, y: 440.0 };
    let screen = fm::project_2d(world, origin, 180.0);
    unsafe { fm::draw_2d(&screen, 180.0, style) };
}
```

## Attach a model

`bone_matrix` returns an orthonormal transform in raylib's matrix layout. Local +Y runs from parent to child. Local +Z follows the projected world-space hint. A zero or parallel hint falls back to +Z, then +X. To keep twist continuous when a bone turns through the hint, pass the previous matrix's +Z column as the next hint.

The fraction locates the prop along the segment. Zero places it on the parent, one on the child. Other values can move the anchor beyond the segment. The example attaches a pre-sized prop at the left hand, joint 8. Call it inside the 3D pass with a live model. The host retains ownership of that model.

```rust,no_run
use figure_motion_raylib::{self as fm, ffi};

unsafe fn hand_prop(world: &fm::WorldPose, mut model: ffi::Model) {
    let forward = ffi::Vector3 { x: 0.0, y: 0.0, z: 1.0 };
    if let Some(transform) = fm::bone_matrix(world, 8, forward, 1.0) {
        model.transform = transform;
        unsafe { ffi::DrawModel(model, ffi::Vector3::default(), 1.0, ffi::Color::WHITE) };
    }
}
```

Use a model authored around its attachment origin. The function replaces the supplied model transform for the draw. A missing or collapsed bone returns `None`.

## Geometry budget

`src/lib.rs` contains the public types and CPU transforms. `src/draw.rs` generates tapered limbs, fitted armour, a curved visor and bevelled shoes. Vertex colours provide directional shading without textures or custom shaders. Each call uses stack arrays and one rlgl triangle submission. Raylib may split the submission according to its batch capacity.

| View | Maximum triangles per actor | Submitted vertices |
| --- | ---: | ---: |
| 3D | 3,000 | 9,000 |
| 2D | 424 | 1,272 |

These are geometry counts measured in tests. Frame rate depends on the host graphics stack, display resolution and number of actors. Use the 2D path for compact previews or large groups.

To capture a native preview from this directory, run the desktop example with a clip ID, time in seconds and optional yaw in radians.

```sh
cargo run --manifest-path ../demo/Cargo.toml -- --clip run --time 0.06 --yaw 0.84 --capture runner.png
```
