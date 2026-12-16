//! Controller-first Motion gallery. Screenshots use the same viewport and draw pass.
mod art;
mod state;

use art::{disk, line, point, rect, rgb, Landscape, INK, PAPER, RED};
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

#[derive(Clone, Copy)]
struct Layout {
    w: f32,
    h: f32,
    scale: f32,
    stage: f32,
    cards: usize,
}
impl Layout {
    fn new(w: f32, h: f32) -> Self {
        let scale = (w / 640.).min(h / 480.).clamp(0.75, 2.8);
        let stage = h - 166. * scale;
        let cards = if w / scale >= 850. { 7 } else { 5 };
        Self {
            w,
            h,
            stage,
            cards,
            scale,
        }
    }
    fn card(self, i: usize) -> rl::Rectangle {
        let pitch = (self.w - 32. * self.scale) / self.cards as f32;
        rect(
            20. * self.scale + i as f32 * pitch,
            self.stage + 49. * self.scale,
            pitch - 8. * self.scale,
            76. * self.scale,
        )
    }
    fn slot(self, v: &Gallery, i: usize) -> usize {
        let len = v.groups[v.group].len();
        (v.index + len + i - self.cards / 2) % len
    }
    fn pointer(self, v: &mut Gallery) {
        unsafe {
            let m = rl::GetMousePosition();
            let x = m.x / self.scale;
            if rl::IsMouseButtonPressed(0) {
                if m.y >= self.stage && m.y < self.stage + 46. * self.scale {
                    if x < 60. {
                        v.press(Button::A)
                    } else if x > self.w / self.scale - 73. {
                        v.press(Button::Y)
                    } else if !v.entry().still() {
                        self.scrub(v, m.x)
                    }
                } else if x < 180. && (m.y - self.stage * 0.315).abs() < 23. * self.scale {
                    v.press(Button::Down);
                } else if m.x > self.w - 123. * self.scale && m.y < 60. * self.scale {
                    v.press(Button::X)
                } else {
                    for i in 0..self.cards {
                        if rl::CheckCollisionPointRec(m, self.card(i)) {
                            v.select(v.group, self.slot(v, i));
                            break;
                        }
                    }
                }
            } else if rl::IsMouseButtonDown(0) {
                if m.y < self.stage {
                    v.angle =
                        (v.angle - rl::GetMouseDelta().x * 0.55 / self.scale).rem_euclid(360.);
                } else if m.y < self.stage + 46. * self.scale
                    && x > 60.
                    && x < self.w / self.scale - 73.
                    && !v.entry().still()
                {
                    self.scrub(v, m.x)
                }
            }
        }
    }
    fn scrub(self, v: &mut Gallery, x: f32) {
        let f = (x - 143. * self.scale) / (self.w - 229. * self.scale);
        v.seek(f as f64 * v.entry().clip.duration())
    }
}

fn draw(v: &Gallery, ui: &mut Painter, bg: &Landscape, view: Layout, zh: bool) {
    let Layout {
        w,
        h,
        scale: k,
        stage,
        cards,
    } = view;
    let label = |cn, en| if zh { cn } else { en };
    let item = v.entry();
    let (fg, accent) = if v.skin == Skin::Ink {
        (INK, RED)
    } else {
        (PAPER, rgb(0xffaa81))
    };
    let muted = rgb(0x525d55);
    bg.paint(w, stage, v.skin);
    art::figure(
        item.clip.sample(v.time),
        item,
        v.time,
        v.angle,
        v.skin,
        w,
        stage,
    );
    let x = 25. * k;
    disk(point(x + 7. * k, 27. * k), 8.5 * k, RED);
    line(
        point(x + 1. * k, 31. * k),
        point(x + 9. * k, 22. * k),
        2.2 * k,
        PAPER,
    );
    line(
        point(x + 8. * k, 32. * k),
        point(x + 13. * k, 25. * k),
        1.5 * k,
        PAPER,
    );
    ui.text_mid("Motion", x + 23. * k, 26. * k, 22. * k, Display, fg);
    let skin = match v.skin {
        Skin::Ink => label("水墨", "Ink"),
        Skin::Rig => label("骨架", "Rig"),
        Skin::Neon => label("霓虹", "Neon"),
    };
    ui.text_right(
        &format!("{}     /     {:03.0}°", skin, v.angle.rem_euclid(360.)),
        w - x,
        26. * k,
        15. * k,
        Bold,
        fg,
    );
    let group = [
        label("基础", "Basics"),
        label("格斗", "Arena"),
        label("定姿", "Poses"),
    ][v.group];
    let cy = stage * 0.315;
    line(point(x, cy), point(x + 19. * k, cy), 2. * k, accent);
    ui.text_mid(
        &format!(
            "{}    {:02} / {:02}",
            group,
            v.index + 1,
            v.groups[v.group].len()
        ),
        x + 26. * k,
        cy,
        15. * k,
        Bold,
        fg,
    );
    let title = if zh { item.zh } else { item.en };
    let size = (38. * k).min(38. * k * (w * 0.264 / ui.measure(title, 38. * k, Display)));
    ui.text_mid(title, x, cy + 37. * k, size, Display, fg);
    ui.text_mid(&item.key, x + 1. * k, cy + 72. * k, 14. * k, Bold, fg);
    let cy = stage + 24. * k;
    disk(point(36. * k, cy), 15. * k, INK);
    if v.playing {
        for dx in [-2.7, 2.7] {
            line(
                point((36. + dx) * k, cy - 5. * k),
                point((36. + dx) * k, cy + 5. * k),
                2.2 * k,
                PAPER,
            )
        }
    } else {
        unsafe {
            rl::DrawTriangle(
                point(33. * k, cy - 6. * k),
                point(33. * k, cy + 6. * k),
                point(43. * k, cy),
                PAPER,
            )
        }
    }
    let duration = item.clip.duration();
    let timing = if item.still() {
        label("单帧定姿", "Still pose").to_owned()
    } else {
        format!("{:.2} / {:.2}", v.time, duration)
    };
    ui.text_mid(&timing, 61. * k, cy, 13. * k, Bold, INK);
    let a = 143. * k;
    let b = w - 86. * k;
    line(point(a, cy), point(b, cy), 1.5 * k, rgb(0xdadad1));
    for i in 0..=50 {
        let tx = a + (b - a) * i as f32 / 50.;
        let r = if i % 5 == 0 { 5. } else { 2.5 };
        line(
            point(tx, cy - r * k),
            point(tx, cy + r * k),
            k,
            rgb(0xc2c6bb),
        );
    }
    let pos = a + (b - a) * (v.time / duration) as f32;
    line(point(a, cy), point(pos, cy), 2. * k, RED);
    disk(point(pos, cy), 4.7 * k, RED);
    ui.text_right(
        &format!("{}x", SPEEDS[v.speed]),
        w - x,
        cy,
        14. * k,
        Bold,
        INK,
    );
    for i in 0..cards {
        let idx = view.slot(v, i);
        let e = &v.groups[v.group][idx];
        let r = view.card(i);
        let selected = idx == v.index;
        let center = r.x + r.width * 0.5;
        unsafe {
            rl::DrawRectangleRounded(
                r,
                0.182,
                4,
                if selected {
                    rgb(0xf9e9df)
                } else {
                    rgb(0xebece5)
                },
            );
            if selected {
                rl::DrawRectangleRoundedLinesEx(r, 0.182, 4, 1.4 * k, RED)
            }
        }
        art::preview(
            e,
            point(center, r.y + 28. * k),
            r.width - 12. * k,
            45. * k,
            selected,
        );
        ui.text_center(
            if zh { e.zh } else { e.en },
            center,
            r.y + 62. * k,
            14. * k,
            Bold,
            if selected { RED } else { muted },
        );
    }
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
    let y = h - 19. * k;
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
                    line(a, b, 1.65 * k, RED);
                }
            }
            left += 24. * k;
        } else {
            left += ui.text_mid(key, left, y, 13. * k, Bold, RED) + 5. * k;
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
                view.pointer(v);
                v.tick(dt);
            }
            ui.scale = 1.;
            ui.dpi = rl::GetWindowScaleDPI().x.max(1.);
            ui.begin_frame();
            rl::BeginDrawing();
            rl::ClearBackground(PAPER);
            draw(v, &mut ui, &bg, view, zh);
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
