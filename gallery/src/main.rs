//! Controller-first Motion gallery. Screenshots use the same viewport and draw pass.
mod art;
mod carousel;
mod landscape;
use carousel::{Layout, Pointer};
use landscape::Landscape;
mod state;

use art::{disk, line, point, rgb, INK, PAPER, RED};
use gizlet_device_input::Input;
use motion::{ffi as rl, Library};
use rayui::{
    paint::Painter,
    platform::fonts::{
        Fonts,
        Weight::{Bold, Display, Regular},
    },
    theme::Theme,
};
use state::{Gallery, Settings, Skin, SPEEDS};
use std::{env, error::Error, ffi::CString};

fn draw(
    v: &Gallery,
    ui: &mut Painter,
    bg: &Landscape,
    ripples: &art::Ripple,
    view: Layout,
    zh: bool,
) {
    let Layout { w, h, k, .. } = view;
    let label = |cn, en| if zh { cn } else { en };
    let item = v.entry();
    let water = art::accent(v.skin);
    let (fg, accent) = if v.skin == Skin::Ink {
        (INK, RED)
    } else {
        (PAPER, water)
    };
    bg.paint(w, h, v.skin);
    art::figure(v.player.sample(), v.lens(), v.skin, w, h * 0.62);
    let x = 24. * k;
    let header = 25. * k;
    // Brush-cut Motion wordmark. The same mark is used by the web gallery.
    let mark = |u: f32, q: f32| point(x + u * k, header + q * k);
    for (u, a, b, d) in [
        (0., 8., 5., -8.),
        (5., -8., 8., 4.),
        (8., 4., 17., -8.),
        (17., -8., 12., 8.),
    ] {
        line(mark(u, a), mark(b, d), 4. * k, accent)
    }
    ui.text_mid("Motion", x + 24. * k, header, 22. * k, Display, fg);
    let skin = match v.skin {
        Skin::Ink => label("水墨", "Ink"),
        Skin::Rig => label("骨架", "Rig"),
        Skin::Neon => label("霓虹", "Neon"),
    };
    let angle = if v.angle > 180. {
        v.angle - 360.
    } else {
        v.angle
    };
    ui.text_right(
        &format!("{skin}   /   {angle:.0}°"),
        w - x,
        header,
        14. * k,
        Bold,
        fg,
    );
    let groups = [
        label("基础", "Basics"),
        label("格斗", "Arena"),
        label("定姿", "Poses"),
    ];
    for (i, text) in groups.iter().enumerate() {
        let tx = w * 0.5 + (i as f32 - 1.) * 66. * k;
        let active = i == v.group;
        ui.text_center(
            text,
            tx,
            header,
            14. * k,
            if active { Bold } else { Regular },
            if active { fg } else { art::faded(fg, 170) },
        );
        if active {
            line(
                point(tx - 12. * k, header + 13. * k),
                point(tx + 12. * k, header + 13. * k),
                2. * k,
                accent,
            );
        }
    }
    let cy = h * 0.183;
    line(point(x, cy), point(x + 21. * k, cy), 2. * k, accent);
    ui.text_mid(
        &format!(
            "{}    {:02} / {:02}",
            groups[v.group],
            v.index + 1,
            v.groups[v.group].len()
        ),
        x + 29. * k,
        cy,
        14. * k,
        Bold,
        fg,
    );
    let title = if zh { item.zh } else { item.en };
    let size = (39. * k).min(39. * k * (w * 0.267 / ui.measure(title, 39. * k, Display)));
    ui.text_mid(title, x, cy + 35. * k, size, Display, fg);
    ui.text_mid(&item.key, x, cy + 68. * k, 14. * k, Bold, fg);

    // The player floats on the lake, with the water visible between ticks.
    let cy = view.play_y();
    let a = point(37. * k, cy);
    disk(a, 14.7 * k, PAPER);
    if v.playing {
        for dx in [-2.7, 2.7] {
            line(
                point(a.x + dx * k, cy - 5. * k),
                point(a.x + dx * k, cy + 5. * k),
                2.4 * k,
                INK,
            )
        }
    } else {
        unsafe {
            rl::DrawTriangle(
                point(a.x - 3. * k, cy - 6. * k),
                point(a.x - 3. * k, cy + 6. * k),
                point(a.x + 6.5 * k, cy),
                INK,
            )
        }
    }
    let duration = item.clip.duration();
    let timing = if item.still() {
        label("单帧定姿", "Still pose").to_owned()
    } else {
        format!("{:.2} / {:.2}", v.time, duration)
    };
    ui.text_mid(&timing, 61. * k, cy, 13. * k, Bold, PAPER);
    let (a, b) = view.rail();
    let pos = a + (b - a) * (v.time / duration) as f32;
    if item.still() {
        let y = cy;
        let next = v.groups[v.group].len();
        for i in 0..next {
            let x = a + (b - a) * i as f32 / (next - 1) as f32;
            disk(
                point(x, y),
                if i == v.index { 4.8 * k } else { 2.5 * k },
                if i == v.index {
                    water
                } else {
                    art::faded(PAPER, 142)
                },
            );
        }
        ui.text_right(
            &format!("{:02} / {next}", v.index + 1),
            w - x,
            cy,
            14. * k,
            Bold,
            PAPER,
        );
    } else {
        line(point(a, cy), point(b, cy), 1.4 * k, art::faded(PAPER, 120));
        for i in 0..=40 {
            let tx = a + (b - a) * i as f32 / 40.;
            let t = if i % 5 == 0 { 4. } else { 1.6 };
            line(
                point(tx, cy - t * k),
                point(tx, cy + t * k),
                k,
                art::faded(PAPER, 124),
            );
        }
        line(point(a, cy), point(pos, cy), 2.4 * k, water);
        disk(point(pos, cy), 5.2 * k, water);
        ui.text_right(
            &format!("{}x", SPEEDS[v.speed]),
            w - x,
            cy,
            15. * k,
            Bold,
            PAPER,
        );
    }
    for (idx, _) in v.groups[v.group].iter().enumerate() {
        if let Some(slot) = view.position(idx, v) {
            ripples.draw(&slot, v.skin);
        }
    }
    for (idx, e) in v.groups[v.group].iter().enumerate() {
        let Some(slot) = view.position(idx, v) else {
            continue;
        };
        art::miniature(e, &slot, v.skin);
        let focus = slot.strength;
        let muted = art::blend(rgb(0xa6bfbd), PAPER, slot.scale * 0.57);
        let color = art::faded(art::blend(muted, water, focus), (255. * slot.alpha) as u8);
        let name = if zh { e.zh } else { e.en };
        let size = (13. + focus * 2.0) * k;
        let width = (slot.width + 8. * k).max(50. * k);
        let text_size = size.min(size * width / ui.measure(name, size, Bold));
        let y = slot.floor + 17. * k + focus * 7. * k;
        if focus > 0. {
            let y = slot.floor + 10. * k;
            let s = 4. * k * focus;
            unsafe {
                rl::DrawTriangle(
                    point(slot.x - s, y),
                    point(slot.x, y + s),
                    point(slot.x + s, y),
                    color,
                )
            }
        }
        ui.text_center(name, slot.x, y, text_size, Bold, color);
    }
    let muted = rgb(0xc1d1ce);
    let hints = [
        ("leftright", label("动作", "Clip")),
        ("updown", label("分类", "Group")),
        (
            "A",
            if item.still() {
                label("下个", "Next")
            } else if v.playing {
                label("暂停", "Pause")
            } else {
                label("播放", "Play")
            },
        ),
        ("X", label("换肤", "Skin")),
        ("Y", label("倍速", "Speed")),
        ("L1 R1", label("旋转", "Orbit")),
        ("L2 R2", label("逐帧", "Step")),
        ("B", label("退出", "Exit")),
    ];
    let rows = if item.still() { 6 } else { 8 };
    let visible = hints
        .iter()
        .enumerate()
        .filter(|(i, _)| !item.still() || (*i != 4 && *i != 6));
    let total = visible
        .clone()
        .map(|(i, (key, text))| {
            let key_w = if i < 2 {
                19. * k
            } else {
                ui.measure(key, 13. * k, Bold)
            };
            key_w + ui.measure(text, 14. * k, Regular) + 5. * k
        })
        .sum::<f32>();
    let gap = (w - total - 44. * k) / (rows - 1) as f32;
    let mut left = 22. * k;
    let y = h - 17. * k;
    for (i, (key, text)) in visible {
        if i < 2 {
            for s in [-1., 1.] {
                let a = if i == 0 {
                    point(left + 9.5 * k + 7. * k * s, y)
                } else {
                    point(left + 9.5 * k + 5. * k * s, y + 2. * k * s)
                };
                for t in [-1., 1.] {
                    let b = if i == 0 {
                        point(a.x - s * 3.5 * k, a.y + t * 3.5 * k)
                    } else {
                        point(a.x + t * 3.5 * k, a.y - s * 4. * k)
                    };
                    line(a, b, 1.65 * k, water);
                }
            }
            left += 24. * k;
        } else {
            left += ui.text_mid(key, left, y, 13. * k, Bold, water) + 5. * k;
        }
        left += ui.text_mid(text, left, y, 14. * k, Regular, muted) + gap;
    }
}

fn main() -> Result<(), Box<dyn Error>> {
    let lib = Library::builtin()?;
    let mut v = Gallery::new(&lib);
    let mut args = env::args().skip(1);
    let mut size = if cfg!(feature = "gizlet-os") {
        (0, 0)
    } else {
        (1024, 768)
    };
    let mut screenshot = None;
    let mut flags = if cfg!(feature = "gizlet-os") {
        0
    } else {
        rl::ConfigFlags::FLAG_WINDOW_RESIZABLE as u32
            | rl::ConfigFlags::FLAG_WINDOW_HIGHDPI as u32
            | rl::ConfigFlags::FLAG_MSAA_4X_HINT as u32
    };
    if let Some(flag) = args.next() {
        if flag != "--screenshot" {
            return Err("expected --screenshot PATH [CLIP] [ink|rig|neon] [WxH]".into());
        }
        screenshot = Some(CString::new(args.next().ok_or("missing screenshot path")?)?);
        flags =
            rl::ConfigFlags::FLAG_WINDOW_HIDDEN as u32 | rl::ConfigFlags::FLAG_MSAA_4X_HINT as u32;
        if let Some(key) = args.next() {
            if !v.find(&key) {
                return Err("unknown clip".into());
            }
        }
        if let Some(skin) = args.next() {
            v.skin = serde_json::from_value(serde_json::Value::String(skin))?
        }
        if let Some(dim) = args.next() {
            let (w, h) = dim.split_once('x').ok_or("expected WxH")?;
            size = (
                w.parse::<i32>()?.clamp(640, 3840),
                h.parse::<i32>()?.clamp(480, 2160),
            );
        }
        v.seek(v.entry().preview * v.entry().clip.duration());
    } else if let Some(saved) = Settings::load() {
        v.restore(saved)
    }
    let zh = !env::var("GIZLET_LANG")
        .unwrap_or_default()
        .starts_with("en");
    // All graphics and input calls happen on the main thread with a live context.
    unsafe {
        rl::SetConfigFlags(flags);
        rl::InitWindow(size.0, size.1, c"Motion".as_ptr());
        if !rl::IsWindowReady() || rl::rlGetShaderIdDefault() == 0 {
            return Err("raylib window unavailable".into());
        }
        rl::SetExitKey(0);
        if !cfg!(feature = "gizlet-os") {
            rl::SetWindowMinSize(640, 480)
        }
        rl::SetTargetFPS(60);
    }
    let result = run(&mut v, screenshot.as_ref(), zh);
    unsafe { rl::CloseWindow() }
    if screenshot.is_none() {
        if let Err(e) = v.settings().save() {
            eprintln!("Could not save preferences: {e}")
        }
    }
    result
}

fn run(v: &mut Gallery, output: Option<&CString>, zh: bool) -> Result<(), Box<dyn Error>> {
    let font_seed = v
        .groups
        .iter()
        .flatten()
        .flat_map(|e| [e.en, e.zh])
        .chain(["水墨骨架霓虹基础格斗定姿单帧动作分类下个暂停播放换肤倍速旋转逐帧退出°?"]);
    let mut ui = Painter::new(Fonts::new(font_seed), Theme::default());
    let mut input = Input::default();
    let bg = Landscape::new();
    let mut pointer = Pointer::default();
    let ripples = art::Ripple::new();
    v.settle();
    let mut frames = 0;
    loop {
        unsafe {
            if output.is_none() && rl::WindowShouldClose() {
                break;
            }
            let w = rl::GetScreenWidth() as f32;
            let h = rl::GetScreenHeight() as f32;
            let view = Layout::new(w, h);
            if output.is_none() {
                let dt = rl::GetFrameTime().clamp(0., 0.08) as f64;
                if !v.input(&input.read(rl::GetTime()), dt) {
                    break;
                }
                pointer.read(v, view);
                v.tick(dt);
            }
            ui.scale = 1.;
            ui.dpi = rl::GetWindowScaleDPI().x.max(1.);
            ui.begin_frame();
            rl::BeginDrawing();
            rl::ClearBackground(PAPER);
            draw(v, &mut ui, &bg, &ripples, view, zh);
            rl::EndDrawing();
            frames += 1;
            if let Some(output) = output.filter(|_| frames >= 4) {
                let image = rl::LoadImageFromScreen();
                let ok = rl::ExportImage(image, output.as_ptr());
                rl::UnloadImage(image);
                if !ok {
                    return Err("could not write screenshot".into());
                }
                break;
            }
        }
    }
    Ok(())
}
