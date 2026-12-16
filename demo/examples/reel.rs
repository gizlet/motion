// Emit a deterministic 30 fps RGBA preview to stdout. See README for ffmpeg.
use figure_motion_raylib::{self as fm, ffi as rl};
use std::io::{self, Write};
fn p(x: f32, y: f32, z: f32) -> rl::Vector3 {
    rl::Vector3 { x, y, z }
}
const fn c(r: u8, g: u8, b: u8) -> rl::Color {
    rl::Color { r, g, b, a: 255 }
}
fn main() -> io::Result<()> {
    let data = fm::Pack::from_slice(include_bytes!("../../data/motions.json")).unwrap();
    let w = 1024;
    let h = 640;
    let mut out = io::BufWriter::new(io::stdout().lock());
    let style = fm::Style {
        core: c(224, 236, 235),
        head: c(248, 238, 213),
        joint: c(229, 235, 222),
        left: c(84, 222, 188),
        right: c(255, 136, 100),
        feet: c(172, 207, 206),
        ..fm::Style::default()
    };
    // SAFETY: the renderer owns the hidden context. The RGBA memory borrowed here
    // is valid from LoadImageFromScreen until its matching UnloadImage.
    unsafe {
        rl::SetTraceLogLevel(rl::TraceLogLevel::LOG_NONE as i32);
        rl::SetConfigFlags(
            rl::ConfigFlags::FLAG_WINDOW_HIDDEN as u32 | rl::ConfigFlags::FLAG_MSAA_4X_HINT as u32,
        );
        rl::InitWindow(w, h, c"Motion".as_ptr());
        assert!(rl::IsWindowReady());
        let mut player = fm::Player::new(data.clip("walk").unwrap());
        for i in 0..390 {
            let time = i as f32 / 30.;
            let (index, id, label) = match i {
                0..=59 => (1, "walk", c"WALK"),
                60..=119 => (2, "run", c"RUN"),
                120..=158 => (3, "jump", c"JUMP"),
                159..=200 => (4, "squat", c"SQUAT"),
                201..=245 => (5, "wave", c"WAVE"),
                246..=280 => (6, "P001", c"P001"),
                281..=317 => (7, "P011", c"P011"),
                318..=357 => (8, "P012", c"P012"),
                _ => (9, "P008", c"P008"),
            };
            if player.clip().id() != id {
                player.play(data.clip(id).unwrap(), if index < 5 { 0.14 } else { 0.42 })
            }
            let pose = player.tick(1. / 30.);
            let yaw = 1.1 - 0.94 * (0.5 - 0.5 * (time / 13. * std::f32::consts::PI).cos());
            let world = fm::world_pose(
                &pose,
                fm::Transform {
                    yaw,
                    ..Default::default()
                },
            );
            let cam = rl::Camera3D {
                position: p(0., 1.85, 5.),
                target: p(0., 1.025, 0.),
                up: p(0., 1., 0.),
                fovy: 2.72,
                projection: rl::CameraProjection::CAMERA_ORTHOGRAPHIC as i32,
            };
            rl::BeginDrawing();
            rl::ClearBackground(c(12, 24, 29));
            rl::BeginMode3D(cam);
            let grid = |x: f32, z: f32| {
                p(
                    x * yaw.cos() + z * yaw.sin(),
                    0.,
                    z * yaw.cos() - x * yaw.sin(),
                )
            };
            let offset = player.distance().rem_euclid(0.4) as f32;
            for j in -13..=13 {
                let d = j as f32 * 0.4;
                rl::DrawLine3D(grid(d, -5.), grid(d, 5.), c(30, 51, 57));
                rl::DrawLine3D(grid(-5., d - offset), grid(5., d - offset), c(30, 51, 57));
            }
            fm::draw_3d(&world, &style);
            rl::EndMode3D();
            rl::DrawText(c"FIGURE MOTION".as_ptr(), 38, 34, 26, style.core);
            rl::DrawText(
                c"RAYLIB  /  21 JOINTS".as_ptr(),
                40,
                68,
                16,
                c(147, 170, 173),
            );
            rl::DrawText(label.as_ptr(), w - 157, 35, 26, style.left);
            for j in 0..9 {
                rl::DrawRectangle(
                    40 + j * 105,
                    h - 38,
                    99,
                    4,
                    if j < index { style.left } else { c(52, 77, 80) },
                );
            }
            rl::rlDrawRenderBatchActive();
            let img = rl::LoadImageFromScreen();
            assert!(
                !img.data.is_null()
                    && img.width == w
                    && img.height == h
                    && img.format == rl::PixelFormat::PIXELFORMAT_UNCOMPRESSED_R8G8B8A8 as i32
            );
            let bytes = std::slice::from_raw_parts(img.data as *const u8, (w * h * 4) as usize);
            let ok = out.write_all(bytes);
            rl::UnloadImage(img);
            rl::EndDrawing();
            ok?;
        }
        rl::CloseWindow();
    }
    out.flush()
}
