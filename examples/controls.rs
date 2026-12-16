// Run with cargo run --features raylib --example controls. Add -- --list to inspect the packs.
use motion::{ffi as rl, Library, Style, Transform};
use rl::{Color, KeyboardKey as Key, Vector3};
use std::{env, error::Error, ffi::CString};

fn v(x: f32, y: f32, z: f32) -> Vector3 {
    Vector3 { x, y, z }
}
fn main() -> Result<(), Box<dyn Error>> {
    let lib = Library::builtin()?;
    let keys: Vec<_> = lib
        .clips()
        .map(|(ns, c)| format!("{ns}/{}", c.id()))
        .collect();
    let mut args = env::args().skip(1);
    if let Some(flag) = args.next() {
        if flag == "--list" {
            for (key, (_, clip)) in keys.iter().zip(lib.clips()) {
                let mode = if clip.key_count() == 1 {
                    "pose"
                } else if clip.is_looping() {
                    "loop"
                } else {
                    "once"
                };
                println!(
                    "{key:18} {mode:6} {:4.2} s  {}",
                    clip.duration(),
                    clip.name()
                );
            }
            return Ok(());
        }
        return Err("Expected --list or no arguments".into());
    }

    let mut hero = lib.actor("fight/idle")?;
    let style = Style::default();
    let mut selected = keys.iter().position(|k| k == "fight/idle").unwrap();
    let mut frozen = false;
    let mut facing = 0.80f32;
    // SAFETY: create a context on the main thread before reading input or drawing.
    // All 3D draw calls execute within the lifetime of that context and its 3D pass.
    unsafe {
        rl::SetConfigFlags(rl::ConfigFlags::FLAG_MSAA_4X_HINT as u32);
        rl::InitWindow(940, 640, c"Motion / controls".as_ptr());
        if !rl::IsWindowReady() {
            return Err("Cannot open a raylib window".into());
        }
        rl::SetTargetFPS(60);
        while !rl::WindowShouldClose() {
            let dt = rl::GetFrameTime().clamp(0., 0.08) as f64;
            let press = |k: Key| rl::IsKeyPressed(k as i32);
            if press(Key::KEY_LEFT) || press(Key::KEY_RIGHT) {
                selected = (selected
                    + if press(Key::KEY_LEFT) {
                        keys.len() - 1
                    } else {
                        1
                    })
                    % keys.len();
                hero.play(&keys[selected], 0.12)?;
                frozen = false;
            }
            if press(Key::KEY_R) {
                hero.play(&keys[selected], 0.05)?
            }
            if press(Key::KEY_ENTER) {
                frozen = !frozen
            }
            let base = if rl::IsKeyDown(Key::KEY_L as i32) {
                "fight/guard"
            } else if rl::IsKeyDown(Key::KEY_D as i32) {
                "base/run"
            } else {
                &keys[selected]
            };
            hero.set_base(base, 0.12)?;
            for (key, clip) in [
                (Key::KEY_J, "fight/jab"),
                (Key::KEY_K, "fight/kick"),
                (Key::KEY_SPACE, "base/jump"),
            ] {
                if press(key) {
                    hero.play_once(clip, 0.055)?;
                    frozen = false
                }
            }
            if rl::IsMouseButtonDown(0) {
                facing += rl::GetMouseDelta().x * 0.011
            }
            let pose = hero.tick(if frozen { 0. } else { dt });
            let world = motion::world_pose(
                &pose,
                Transform {
                    yaw: facing,
                    ..Default::default()
                },
            );
            let cam = rl::Camera3D {
                position: v(0., 1.68, 5.),
                target: v(0., 1.04, 0.),
                up: v(0., 1., 0.),
                fovy: 2.88,
                projection: rl::CameraProjection::CAMERA_ORTHOGRAPHIC as i32,
            };
            let status = CString::new(format!(
                "{}    /    {}     {:.2} s",
                keys[selected],
                hero.clip().id(),
                hero.time()
            ))?;
            rl::BeginDrawing();
            rl::ClearBackground(Color::new(14, 26, 33, 255));
            rl::BeginMode3D(cam);
            for k in -10..=10 {
                let t = k as f32 * 0.35;
                let grid = Color::new(37, 59, 67, 255);
                rl::DrawLine3D(v(-4., 0., t), v(4., 0., t), grid);
                rl::DrawLine3D(v(t, 0., -4.), v(t, 0., 4.), grid);
            }
            motion::draw_3d(&world, &style);
            rl::EndMode3D();
            rl::DrawText(
                c"MOTION".as_ptr(),
                25,
                23,
                26,
                Color::new(86, 235, 186, 255),
            );
            rl::DrawText(status.as_ptr(), 25, 56, 18, Color::WHITE);
            rl::DrawText(
                c"LEFT / RIGHT  select    D  run    L  guard    J  jab    K  kick    SPACE  jump"
                    .as_ptr(),
                25,
                584,
                18,
                Color::WHITE,
            );
            rl::DrawText(
                c"R  replay    ENTER  pause    DRAG  orbit    ESC  quit".as_ptr(),
                25,
                611,
                15,
                Color::new(178, 206, 218, 255),
            );
            rl::EndDrawing();
        }
        rl::CloseWindow();
    }
    Ok(())
}
