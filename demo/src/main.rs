// Desktop viewer for Figure Motion. Native game hosts provide their own input and window.
use figure_motion_raylib as fm;
use fm::ffi::{
    self as rl, Camera3D, Color, ConfigFlags as Flag, KeyboardKey as Key, Vector2, Vector3,
};
use std::{env, ffi::CString, fs, process};

const STARTER: &[u8] = include_bytes!("../../data/motions.json");
const fn hex(v: u32) -> Color {
    Color {
        r: (v >> 16) as u8,
        g: (v >> 8) as u8,
        b: v as u8,
        a: 255,
    }
}
const BG: Color = hex(0x141e30);
const INK: Color = hex(0xf0f3e7);
const DIM: Color = hex(0xa3b4b8);
const MINT: Color = hex(0x66e0bd);

fn xyz(x: f32, y: f32, z: f32) -> Vector3 {
    Vector3 { x, y, z }
}
fn arg(name: &str) -> Option<String> {
    env::args().skip_while(|s| s != name).nth(1)
}
fn pressed(k: Key) -> bool {
    unsafe { rl::IsKeyPressed(k as i32) }
}
fn down(k: Key) -> bool {
    unsafe { rl::IsKeyDown(k as i32) }
}
fn text(t: &str, x: i32, y: i32, size: i32, c: Color) {
    let label = CString::new(t).unwrap_or_default();
    unsafe {
        rl::DrawText(label.as_ptr(), x, y, size, c);
    }
}
fn main() {
    if let Err(e) = run() {
        eprintln!("{e}");
        process::exit(1)
    }
}
fn run() -> Result<(), Box<dyn std::error::Error>> {
    let pack = match arg("--pack") {
        Some(path) => fm::Pack::from_slice(&fs::read(path)?)?,
        None => fm::Pack::from_slice(STARTER)?,
    };
    let clips = pack.clips();
    let mut index = match arg("--clip") {
        Some(id) => clips
            .iter()
            .position(|c| c.id() == id)
            .ok_or_else(|| format!("Unknown clip {id}"))?,
        None => clips.iter().position(|c| c.id() == "run").unwrap_or(0),
    };
    let mut player = fm::Player::new(&clips[index]);
    let stamp = arg("--time")
        .and_then(|v| v.parse::<f64>().ok())
        .unwrap_or(0.14);
    let capture = arg("--capture").map(CString::new).transpose()?;
    let mut planar = env::args().any(|s| s == "--2d");
    let (mut paused, mut speed, mut zoom) = (false, 1.0f64, 1.0f32);
    let mut yaw = if clips[index].speed() > 0. {
        0.75f32
    } else {
        0.37
    };
    let mut pitch = 0.105f32;
    if let Some(value) = arg("--yaw") {
        yaw = value.parse::<f32>()?;
    }
    let style = fm::Style::default();
    let (sw, sh) = if env::args().any(|s| s == "--small") {
        (640, 480)
    } else {
        (1024, 720)
    };
    // SAFETY: The main thread owns the graphics context from InitWindow to CloseWindow.
    unsafe {
        rl::SetTraceLogLevel(rl::TraceLogLevel::LOG_WARNING as i32);
        let mut flags = Flag::FLAG_MSAA_4X_HINT as u32 | Flag::FLAG_WINDOW_RESIZABLE as u32;
        if capture.is_some() {
            flags |= Flag::FLAG_WINDOW_HIDDEN as u32
        }
        rl::SetConfigFlags(flags);
        rl::InitWindow(sw, sh, c"RayMotion  /  raylib".as_ptr());
        if !rl::IsWindowReady() {
            return Err("raylib could not initialize".into());
        }
        rl::SetWindowMinSize(540, 405);
        rl::SetTargetFPS(60);
        let mut count = 0;
        while !rl::WindowShouldClose() {
            let (w, h) = (rl::GetScreenWidth(), rl::GetScreenHeight());
            let dt = rl::GetFrameTime().clamp(0., 0.05);
            let size = if w >= 840 && h >= 580 { 20 } else { 14 };
            let gap = if w >= 840 { 34 } else { 18 };
            let mouse = rl::GetMousePosition();
            let drag = rl::IsMouseButtonDown(rl::MouseButton::MOUSE_BUTTON_LEFT as i32);
            let rect = rl::Rectangle {
                x: gap as f32,
                y: (h - gap - 32) as f32,
                width: (w - gap * 2) as f32,
                height: 18.,
            };
            let mut target = index;
            if pressed(Key::KEY_LEFT) {
                target = (index + clips.len() - 1) % clips.len()
            }
            if pressed(Key::KEY_RIGHT) {
                target = (index + 1) % clips.len()
            }
            if pressed(Key::KEY_SPACE) {
                if let Some(i) = clips.iter().position(|c| c.id() == "jump") {
                    target = i;
                    player.play(&clips[i], 0.12);
                    paused = false
                }
            }
            if pressed(Key::KEY_ENTER) {
                paused = !paused
            }
            if pressed(Key::KEY_F) {
                planar = !planar
            }
            if pressed(Key::KEY_R) {
                player.seek(0.);
                zoom = 1.;
                yaw = 0.;
                pitch = 0.1
            }
            if pressed(Key::KEY_UP) {
                speed = (speed + 0.25).min(2.5)
            }
            if pressed(Key::KEY_DOWN) {
                speed = (speed - 0.25).max(0.25)
            }
            if target != index {
                index = target;
                player.play(&clips[index], 0.16);
                paused = false
            }
            if drag && rl::CheckCollisionPointRec(mouse, rect) {
                player.seek(((mouse.x - rect.x) / rect.width) as f64 * clips[index].duration());
                paused = true
            } else if drag {
                let d = rl::GetMouseDelta();
                yaw += d.x * 0.012;
                pitch = (pitch + d.y * 0.008).clamp(-0.6, 1.15);
            }
            if down(Key::KEY_A) {
                yaw -= dt * 1.8
            }
            if down(Key::KEY_D) {
                yaw += dt * 1.8
            }
            zoom = (zoom + rl::GetMouseWheelMove() * 0.08).clamp(0.6, 2.4);
            if capture.is_some() {
                player.seek(stamp)
            }
            let pose = if paused || capture.is_some() {
                player.sample()
            } else {
                player.tick(dt as f64 * speed)
            };
            let clip = player.clip();
            let centre = if matches!(clip.id(), "P074" | "P075" | "P026") {
                0.59
            } else if matches!(clip.id(), "jump" | "burst" | "victory") {
                1.12
            } else {
                0.90
            };
            let span = (if clip.id() == "jump" {
                3.30
            } else if matches!(clip.id(), "P012" | "P008" | "P011" | "routine") {
                2.98
            } else {
                2.55
            }) / zoom;
            let camera = Camera3D {
                position: xyz(0., centre + 6. * pitch.sin(), 6. * pitch.cos()),
                target: xyz(0., centre, 0.),
                up: xyz(0., 1., 0.),
                fovy: span,
                projection: rl::CameraProjection::CAMERA_ORTHOGRAPHIC as i32,
            };
            let world = fm::world_pose(
                &pose,
                fm::Transform {
                    position: xyz(0., 0., 0.),
                    yaw,
                    scale: 1.,
                },
            );
            rl::BeginDrawing();
            rl::ClearBackground(BG);
            let projected = if planar {
                let ppm = h as f32 / span;
                let ground = h as f32 * 0.5 + centre * ppm;
                rl::DrawLine(0, ground as i32, w, ground as i32, hex(0x40555c));
                let screen = fm::project_2d(
                    &world,
                    Vector2 {
                        x: w as f32 * 0.5,
                        y: ground,
                    },
                    ppm,
                );
                fm::draw_2d(&screen, ppm, &style);
                screen
            } else {
                rl::BeginMode3D(camera);
                let grid = |x: f32, z: f32| {
                    xyz(
                        x * yaw.cos() + z * yaw.sin(),
                        0.,
                        z * yaw.cos() - x * yaw.sin(),
                    )
                };
                let distance = player.distance().rem_euclid(0.4) as f32;
                for k in -11..=11 {
                    let d = k as f32 * 0.4;
                    rl::DrawLine3D(
                        grid(d, -4.5),
                        grid(d, 4.5),
                        if k == 0 { hex(0x3e5c72) } else { hex(0x27384d) },
                    );
                    rl::DrawLine3D(
                        grid(-4.5, d - distance),
                        grid(4.5, d - distance),
                        hex(0x27384d),
                    );
                }
                fm::draw_3d(&world, &style);
                rl::EndMode3D();
                fm::project_camera(&world, camera, w, h)
            };
            if let Some(j) = fm::pick_joint(&projected, mouse, 13.0).filter(|_| capture.is_none()) {
                let p = projected[j];
                rl::DrawCircleLines(p.x as i32, p.y as i32, 12., MINT);
                text(
                    fm::JOINT_NAMES[j],
                    (p.x as i32 + 18).clamp(0, w - 118),
                    p.y as i32 - 9,
                    size,
                    MINT,
                )
            }
            rl::DrawRectangle(0, 0, w, gap + size * 2 + 6, BG);
            rl::DrawRectangle(0, h - gap - 42, w, gap + 42, BG);
            text("RAY  /  MOTION", gap, gap - 6, size, INK);
            text(
                &format!(
                    "RAYLIB    {}    /    21 JOINTS",
                    if planar { "2D" } else { "3D" }
                ),
                gap,
                gap + size - 1,
                size * 3 / 4,
                DIM,
            );
            let mut label = clip
                .id()
                .chars()
                .take(18)
                .collect::<String>()
                .to_uppercase();
            if !label.is_ascii() {
                label = format!("TRACK {}", index + 1)
            }
            text(
                &format!("{:02}    {}", index + 1, label),
                w - gap - size * 10,
                gap - 4,
                size,
                MINT,
            );
            text(
                &format!(
                    "{:.2}x   {:.2} / {:.2}s",
                    speed,
                    player.time(),
                    clip.duration()
                ),
                w - gap - size * 10,
                gap + size - 1,
                size * 3 / 4,
                DIM,
            );
            let y = rect.y as i32 + 8;
            rl::DrawRectangle(gap, y, w - 2 * gap, 4, hex(0x384c53));
            let filled = (rect.width * (player.time() / clip.duration()) as f32) as i32;
            rl::DrawRectangle(gap, y, filled, 4, MINT);
            rl::DrawCircle(gap + filled, y + 2, 5., MINT);
            text(
                if paused { "PAUSED" } else { "PLAY" },
                gap,
                y + 16,
                size * 3 / 4,
                MINT,
            );
            text(
                "LEFT/RIGHT  clip     ENTER  pause     A/D  orbit     F  2D/3D     SPACE  jump",
                gap + size * 4,
                y + 16,
                size * 3 / 4,
                DIM,
            );
            count += 1;
            if let Some(file) = &capture {
                if count == 3 {
                    rl::rlDrawRenderBatchActive();
                    let im = rl::LoadImageFromScreen();
                    let ok = rl::ExportImage(im, file.as_ptr());
                    rl::UnloadImage(im);
                    rl::EndDrawing();
                    rl::CloseWindow();
                    if !ok {
                        return Err("Capture failed".into());
                    }
                    return Ok(());
                }
            }
            rl::EndDrawing();
        }
        rl::CloseWindow();
    }
    Ok(())
}
