//! Controller-first Motion gallery. Screenshots use the same viewport and draw pass.
mod art;
mod carousel;
mod landscape;
mod models;
use carousel::{Layout, Pointer};
use landscape::Landscape;
mod state;

use art::{disk, line, point, rgb, INK, PAPER, RED};
use gizlet_device_input::{Button, Input};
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
    bg: &mut Landscape,
    meshes: &mut models::Models,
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
    let pose = v.player.sample();
    if !meshes.draw(v.skin, pose, v.lens(), w, h) {
        art::figure(pose, v.lens(), v.skin, w, h * 0.632);
    }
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
    let skin = v.skin.label(zh);
    let angle = if v.angle > 180. {
        v.angle - 360.
    } else {
        v.angle
    };
    ui.text_right(
        &format!("{skin}   /   {angle:.0}°"),
        w - x - 17. * k,
        header,
        16. * k,
        Bold,
        fg,
    );
    for side in [-1., 1.] {
        line(
            point(w - x - 4. * k, header + 2. * k),
            point(w - x + (side * 4.5 - 4.) * k, header - 2. * k),
            2. * k,
            accent,
        );
    }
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
        let size = (15. + focus * 2.0) * k;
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
    if let Some(selected) = v.picker {
        unsafe {
            rl::DrawRectangle(0, 0, w as i32, h as i32, art::faded(rgb(0x060e1a), 160));
        }
        let panel = art::rect(w * 0.5 - 181. * k, h * 0.5 - 128. * k, 362. * k, 256. * k);
        unsafe { rl::DrawRectangleRounded(panel, 0.12, 5, rgb(0x14232e)) }
        ui.text_center(
            label("选择形象", "Choose a skin"),
            w / 2.,
            panel.y + 25. * k,
            21. * k,
            Bold,
            PAPER,
        );
        for (i, model) in Skin::ALL.into_iter().enumerate() {
            let tile = view.tile(i);
            let tint = art::accent(model);
            let focused = i == selected;
            let fill = if focused { tint } else { rgb(0x243946) };
            unsafe { rl::DrawRectangleRounded(tile, 0.32, 5, fill) }
            disk(
                point(tile.x + 13. * k, tile.y + tile.height / 2.),
                3.2 * k,
                if focused { INK } else { tint },
            );
            ui.text_center(
                model.label(zh),
                tile.x + tile.width / 2. + 3. * k,
                tile.y + tile.height / 2.,
                18. * k,
                Bold,
                if focused { INK } else { PAPER },
            );
        }
        ui.text_center(
            label(
                "方向键选择    A 确认    B 返回",
                "D-pad to choose    A Apply    B Back",
            ),
            w / 2.,
            panel.y + 232. * k,
            16. * k,
            Bold,
            PAPER,
        );
        return;
    }
    footer(v, ui, view, zh, None);
}

// Use the rendered glyph widths for both positioning and desktop hit testing.
fn footer(
    v: &Gallery,
    ui: &mut Painter,
    view: Layout,
    zh: bool,
    click: Option<f32>,
) -> Option<Button> {
    let Layout { w, h, k, .. } = view;
    let item = v.entry();
    let water = art::accent(v.skin);
    let label = |cn, en| if zh { cn } else { en };
    let speed = if v.speed == 0 {
        label("倍速", "Speed").into()
    } else {
        format!("{}x", SPEEDS[v.speed])
    };
    let hints = [
        ("<>", label("动作", "Clip")),
        ("^v", label("分类", "Group")),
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
        ("Y", speed.as_str()),
        ("L1 R1", label("旋转", "Orbit")),
        ("L2 R2", label("逐帧", "Step")),
        ("B", label("退出", "Exit")),
    ];
    let rows = if item.still() { 6 } else { 8 };
    let visible = hints
        .iter()
        .enumerate()
        .filter(|(i, _)| !item.still() || (*i != 4 && *i != 6));
    // Fit the actual glyph widths, including the longer English labels.
    let desired = 19.5 * k;
    let pair_width = ui.measure("L2 R2", 16. * k, Bold) + 10. * k;
    let badge_width = |i| match i {
        0 | 1 => 24. * k,
        5 | 6 => pair_width,
        _ => 21. * k,
    };
    let span = visible
        .clone()
        .map(|(i, (_, title))| badge_width(i) + ui.measure(title, desired, Bold) + 5. * k)
        .sum::<f32>();
    let ratio = ((w - 32. * k - (rows - 1) as f32 * 10. * k) / span).min(1.);
    let size = desired * ratio;
    let t = ratio * k;
    let y = h - 24. * k;
    let gap = (w - span * ratio - 32. * k) / (rows - 1) as f32;
    let mut left = 16. * k;
    for (i, (key, text)) in visible {
        let badge = badge_width(i) * ratio;
        let width = badge + 5. * t + ui.measure(text, size, Bold);
        if let Some(x) = click {
            if x >= left - gap / 2. && x < left + width + gap / 2. {
                let second = x >= left + width / 2.;
                use Button::*;
                return Some(match i {
                    0 => {
                        if second {
                            Right
                        } else {
                            Left
                        }
                    }
                    1 => {
                        if second {
                            Down
                        } else {
                            Up
                        }
                    }
                    2 => A,
                    3 => X,
                    4 => Y,
                    5 => {
                        if second {
                            R1
                        } else {
                            L1
                        }
                    }
                    6 => {
                        if second {
                            R2
                        } else {
                            L2
                        }
                    }
                    _ => B,
                });
            }
            left += width + gap;
            continue;
        }
        if i < 2 {
            for sign in [-1., 1.] {
                let a = if i == 0 {
                    point(left + 12. * t + 9. * t * sign, y)
                } else {
                    point(left + 12. * t + 6. * t * sign, y + 3. * t * sign)
                };
                for d in [-1., 1.] {
                    let to = if i == 0 {
                        point(a.x - sign * 4.7 * t, a.y + d * 5.2 * t)
                    } else {
                        point(a.x + d * 4.5 * t, a.y - sign * 5. * t)
                    };
                    line(a, to, 2.35 * t, water);
                }
            }
        } else {
            let pair = i == 5 || i == 6;
            let rect = art::rect(left, y - 10.5 * t, badge, 21. * t);
            unsafe { rl::DrawRectangleRounded(rect, if pair { 0.45 } else { 1. }, 6, water) }
            ui.text_center(
                key,
                left + badge / 2.,
                y,
                if pair { 16. * t } else { 18. * t },
                Bold,
                INK,
            );
        }
        ui.text_mid(text, left + badge + 5. * t, y, size, Bold, rgb(0xf7faf4));
        left += width + gap;
    }
    None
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
            return Err("expected --screenshot PATH [CLIP] [skin] [WxH]".into());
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
            if skin == "picker" {
                v.press(Button::Select)
            } else {
                v.skin = serde_json::from_value(serde_json::Value::String(skin))?
            }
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
    // Large hidden windows can overflow the macOS placement coordinates when
    // GLFW centers them on a smaller display. Render those captures offscreen.
    let offscreen = screenshot.is_some() && (size.0 > 1024 || size.1 > 768);
    let window = if offscreen { (640, 480) } else { size };
    // All graphics and input calls happen on the main thread with a live context.
    unsafe {
        rl::SetConfigFlags(flags);
        rl::InitWindow(window.0, window.1, c"Motion".as_ptr());
        if !rl::IsWindowReady() || rl::rlGetShaderIdDefault() == 0 {
            return Err("raylib window unavailable".into());
        }
        rl::SetExitKey(0);
        if !cfg!(feature = "gizlet-os") {
            rl::SetWindowMinSize(640, 480)
        }
        rl::SetTargetFPS(60);
    }
    let target = offscreen.then(|| unsafe { rl::LoadRenderTexture(size.0, size.1) });
    let result = run(&mut v, screenshot.as_ref(), target, zh);
    if let Some(target) = target {
        unsafe { rl::UnloadRenderTexture(target) }
    }
    unsafe { rl::CloseWindow() }
    if screenshot.is_none() {
        if let Err(e) = v.settings().save() {
            eprintln!("Could not save preferences: {e}")
        }
    }
    result
}

fn run(
    v: &mut Gallery,
    output: Option<&CString>,
    target: Option<rl::RenderTexture2D>,
    zh: bool,
) -> Result<(), Box<dyn Error>> {
    if target.is_some_and(|t| t.id == 0 || t.texture.id == 0) {
        return Err("could not allocate screenshot buffer".into());
    }
    let font_seed = v
        .groups
        .iter()
        .flatten()
        .flat_map(|e| [e.en, e.zh])
        .chain(["选择形象方向键确认返回极简机甲男女骨水墨骨架霓虹基础格斗定姿单帧动作分类下个暂停播放换肤倍速旋转逐帧退出°?"]);
    let mut ui = Painter::new(Fonts::new(font_seed), Theme::default());
    let mut input = Input::default();
    let mut bg = Landscape::new();
    let mut meshes = models::Models::default();
    let mut pointer = Pointer::default();
    let ripples = art::Ripple::new();
    v.settle();
    let mut frames = 0;
    loop {
        unsafe {
            if output.is_none() && rl::WindowShouldClose() {
                break;
            }
            let (w, h) = match target {
                Some(t) => (t.texture.width as f32, t.texture.height as f32),
                None => (rl::GetScreenWidth() as f32, rl::GetScreenHeight() as f32),
            };
            let view = Layout::new(w, h);
            if output.is_none() {
                let dt = rl::GetFrameTime().clamp(0., 0.08) as f64;
                if !v.input(&input.read(rl::GetTime()), dt) {
                    break;
                }
                let mouse = rl::GetMousePosition();
                if v.picker.is_none() && mouse.y >= h - 44. * view.k && rl::IsMouseButtonPressed(0)
                {
                    match footer(v, &mut ui, view, zh, Some(mouse.x)) {
                        Some(Button::B) => break,
                        Some(Button::L1) => v.angle -= 15.,
                        Some(Button::R1) => v.angle += 15.,
                        Some(b) => v.press(b),
                        None => {}
                    }
                } else {
                    pointer.read(v, view);
                }
                v.tick(dt);
            }
            ui.scale = 1.;
            ui.dpi = rl::GetWindowScaleDPI().x.max(1.);
            ui.begin_frame();
            rl::BeginDrawing();
            if let Some(t) = target {
                rl::BeginTextureMode(t)
            }
            rl::ClearBackground(PAPER);
            draw(v, &mut ui, &mut bg, &mut meshes, &ripples, view, zh);
            if target.is_some() {
                rl::EndTextureMode()
            }
            rl::EndDrawing();
            frames += 1;
            if let Some(output) = output.filter(|_| frames >= 4) {
                let image = if let Some(t) = target {
                    let mut pixels = rl::LoadImageFromTexture(t.texture);
                    if pixels.data.is_null() {
                        return Err("could not read screenshot buffer".into());
                    }
                    rl::ImageFlipVertical(&mut pixels);
                    pixels
                } else {
                    rl::LoadImageFromScreen()
                };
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
