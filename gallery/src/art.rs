//! Procedural brushwork and perspective projection for the motion gallery.
use crate::carousel::Place;
use crate::state::{Entry, Framing, Skin};
use motion::{
    ffi::{self as rl, Color, Rectangle, Vector2 as V},
    Pose,
};
use std::f32::consts::{FRAC_PI_2, TAU};
pub const fn rgb(c: u32) -> Color {
    Color {
        r: (c >> 16) as u8,
        g: (c >> 8) as u8,
        b: c as u8,
        a: 255,
    }
}
pub fn faded(mut c: Color, a: u8) -> Color {
    c.a = a;
    c
}
pub const INK: Color = rgb(0x19231f);
pub const RED: Color = rgb(0xcf4027);
pub const PAPER: Color = rgb(0xf8f6ee);
pub fn point(x: f32, y: f32) -> V {
    V { x, y }
}
pub fn rect(x: f32, y: f32, width: f32, height: f32) -> Rectangle {
    Rectangle {
        x,
        y,
        width,
        height,
    }
}
pub fn line(p: V, q: V, width: f32, c: Color) {
    unsafe { rl::DrawLineEx(p, q, width, c) }
}
pub fn disk(p: V, r: f32, c: Color) {
    unsafe { rl::DrawCircleSector(p, r, 0., 360., if r > 9. { 24 } else { 10 }, c) }
}
fn lerp(p: V, q: V, t: f32) -> V {
    point(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t)
}
fn shift(p: V, x: f32, y: f32) -> V {
    point(p.x + x, p.y + y)
}
pub fn blend(c: Color, b: Color, t: f32) -> Color {
    let ch = |x: u8, y: u8| (x as f32 + (y as f32 - x as f32) * t) as u8;
    Color {
        r: ch(c.r, b.r),
        g: ch(c.g, b.g),
        b: ch(c.b, b.b),
        a: 255,
    }
}
// Each taper is drawn as an anti-clockwise triangle strip.
fn stroke(a: V, b: V, w: f32, v: f32, c: Color) {
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    let r = 0.5 / dx.hypot(dy).max(0.01);
    let offset = |p: V, d: f32| shift(p, dy * r * d, -dx * r * d);
    unsafe {
        rl::DrawTriangle(offset(a, -w), offset(b, -v), offset(a, w), c);
        rl::DrawTriangle(offset(a, w), offset(b, -v), offset(b, v), c);
    }
}
fn ribbon(head: V, u: f32, sign: f32, t: f32) {
    for k in [0., 1.] {
        let mut last = shift(head, -sign * 0.06 * u, -0.012 * u);
        for i in 1..=26 {
            let f = i as f32 / 26.;
            let p = shift(
                head,
                -sign * (0.06 + f * (0.75 + 0.22 * k)) * u,
                u * (-0.012
                    + f * (-0.08 + 0.2 * k)
                    + 0.111 * (f * 6.7 - t * TAU * 2. + k * 0.78).sin() * f.sqrt()),
            );
            let d = (1. - f).sqrt() * 0.041 * u;
            stroke(
                last,
                p,
                d + 0.0025 * u,
                d,
                if k > 0. { rgb(0xdd3e24) } else { rgb(0x9f2a1c) },
            );
            last = p;
        }
    }
}
// A prefiltered water ring replaces one rounded card per pose. The soft light,
// two broken arcs and their reflections share a single small texture.
pub struct Ripple(rl::Texture2D);
impl Ripple {
    pub fn new() -> Self {
        let (w, h) = (384, 96);
        let mut pixels = Vec::with_capacity(w * h);
        for j in 0..h {
            for i in 0..w {
                let x = (2. * (i as f32 + 0.5) / w as f32) - 1.;
                let y = (2. * (j as f32 + 0.5) / h as f32) - 1.;
                let d = (x * x + (y * 1.4).powi(2)).sqrt();
                let ring = |r: f32, s: f32| (1. - (d - r).abs() / s).max(0.);
                let mut value = (1. - d).max(0.) * 0.29 + ring(0.68, 0.045) * 0.94;
                if x.abs() < 0.65 || y.abs() < 0.14 {
                    value += ring(0.843, 0.021) * 0.52
                }
                value += ring(0.68, 0.26) * 0.24;
                if y > 0. {
                    value += ring(0.53, 0.022) * 0.24
                }
                pixels.push(faded(rgb(0xffffff), (value.min(1.) * 255.) as u8));
            }
        }
        let image = rl::Image {
            data: pixels.as_mut_ptr().cast(),
            width: w as i32,
            height: h as i32,
            mipmaps: 1,
            format: rl::PixelFormat::PIXELFORMAT_UNCOMPRESSED_R8G8B8A8 as i32,
        };
        unsafe {
            let t = rl::LoadTextureFromImage(image);
            rl::SetTextureFilter(t, rl::TextureFilter::TEXTURE_FILTER_BILINEAR as i32);
            Self(t)
        }
    }
    pub fn draw(&self, p: &Place, skin: Skin) {
        let emphasis = p.strength;
        let glow = blend(rgb(0xb2d7ce), accent(skin), emphasis);
        let color = faded(glow, ((74. + 181. * emphasis) * p.alpha) as u8);
        let width = p.width * 1.16;
        let h = (p.height * 0.30).min(width * 0.22);
        unsafe {
            rl::DrawTexturePro(
                self.0,
                rect(0., 0., 384., 96.),
                rect(p.x - width / 2., p.floor - h / 2., width, h),
                point(0., 0.),
                0.,
                color,
            );
        }
    }
}
impl Drop for Ripple {
    fn drop(&mut self) {
        unsafe { rl::UnloadTexture(self.0) }
    }
}

pub fn accent(skin: Skin) -> Color {
    match skin {
        Skin::Ink => rgb(0xff9d69),
        Skin::Rig => rgb(0x69efd5),
        Skin::Neon => rgb(0x7ef9ff),
        Skin::Chalk => rgb(0xffdb84),
        Skin::Mech => rgb(0x74edff),
        Skin::G1 => rgb(0x88f5dc),
        Skin::Tesla => rgb(0xffcca5),
        Skin::Male => rgb(0x97dbff),
        Skin::Female => rgb(0xffbfa9),
    }
}

// Pose vertices turn as the carousel rotates. Project each one using its
// own depth; a foot on the near side is larger than a hand on the far side.
pub fn miniature(item: &Entry, slot: &Place, skin: Skin) {
    let pose = item.clip.sample(item.clip.duration() * item.preview);
    let (s, c) = (item.yaw.to_radians() + slot.turn).sin_cos();
    let mut minx = f32::MAX;
    let mut maxx = f32::MIN;
    let mut top = f32::MIN;
    let mut bottom = f32::MAX;
    let p = pose.map(|[x, y, z]| {
        let d = x as f32 * s + z as f32 * c;
        let perspective = 5.5 / (5.5 - d);
        let a = (x as f32 * c - z as f32 * s) * perspective;
        let b = (y as f32 - 0.78 - 0.067 * d) * perspective;
        minx = minx.min(a);
        maxx = maxx.max(a);
        top = top.max(b);
        bottom = bottom.min(b);
        (a, b, d)
    });
    let scale =
        (slot.height / (top - bottom + 0.16).max(0.90)).min(slot.width / (maxx - minx + 0.25));
    let pts = p.map(|(x, y, _)| {
        point(
            slot.x + (x - (minx + maxx) * 0.5) * scale,
            slot.floor - (y - bottom + 0.025) * scale,
        )
    });
    let active = slot.strength;
    let tint = |color: Color| faded(color, (slot.alpha * 255.) as u8);
    let base = match skin {
        Skin::Ink => rgb(0xfff9e9),
        Skin::Rig => rgb(0xdfffea),
        Skin::Neon => rgb(0xacf8ff),
        _ => rgb(0xfff9e9),
    };
    let light = blend(
        rgb(0x92b3b5),
        base,
        ((slot.scale - 0.55) * 1.42 + 0.21 + active * 0.2).min(1.),
    );
    let far = blend(light, rgb(0x273a3e), 0.30);
    let near = if p[5].2 > p[9].2 { 5 } else { 9 };
    let unit = scale.clamp(slot.height * 0.44, slot.height * 0.73);
    let strand = |a: usize, b: usize, wa: f32, wb: f32, tone: Color| {
        let q = pts[a];
        let r = pts[b];
        let width = wa * unit;
        let end = wb * unit;
        stroke(q, r, width, end, tint(tone));
        if slot.alpha > 0.5 {
            disk(q, width * 0.51, tint(tone));
            if width > 3.6 {
                let dx = width * 0.14;
                stroke(
                    shift(q, -dx, 0.),
                    shift(r, -dx * 0.7, 0.),
                    width * 0.35,
                    end * 0.24,
                    tint(blend(tone, PAPER, 0.52)),
                );
            }
        }
    };
    for side in [14 - near, near] {
        if side == near {
            strand(0, 1, 0.152, 0.114, light);
            strand(1, 2, 0.114, 0.143, light);
            strand(2, 4, 0.118, 0.056, light);
        }
        let tone = if side == near { light } else { far };
        let tone = match skin {
            Skin::Chalk | Skin::Mech | Skin::G1 | Skin::Tesla | Skin::Male | Skin::Female => {
                blend(tone, accent(skin), active * 0.44)
            }
            Skin::Ink => tone,
            Skin::Neon => {
                if side == near {
                    tone
                } else {
                    blend(tone, rgb(0xca95ff), 0.84)
                }
            }
            Skin::Rig => blend(
                tone,
                if side == 5 {
                    rgb(0x41edd4)
                } else {
                    rgb(0xff8862)
                },
                0.86,
            ),
        };
        strand(2, side, 0.079, 0.080, tone);
        strand(side, side + 1, 0.09, 0.069, tone);
        strand(side + 1, side + 2, 0.073, 0.05, tone);
        strand(side + 2, side + 3, 0.06, 0.046, tone);
        let leg = side + 8;
        strand(0, leg, 0.115, 0.109, tone);
        strand(leg, leg + 1, 0.121, 0.075, tone);
        strand(leg + 1, leg + 2, 0.081, 0.051, tone);
        strand(leg + 2, leg + 3, 0.078, 0.036, tone);
    }
    let head = pts[4];
    let r = unit * 0.129;
    disk(head, r, tint(far));
    disk(shift(head, -r * 0.11, -r * 0.12), r * 0.88, tint(light));
    if skin == Skin::Ink && active > 0.04 {
        let vermilion = tint(blend(light, rgb(0xff6235), active));
        let dir = if s > 0.16 { -1. } else { 1. };
        let a = shift(head, -dir * r * 0.74, 0.);
        let b = shift(head, -dir * r * 2.30, -r * 0.41);
        let d = shift(head, -dir * r * 3.80, r * 0.05);
        stroke(a, b, r * 0.34, r * 0.51, vermilion);
        stroke(b, d, r * 0.52, r * 0.20, vermilion);
        stroke(d, shift(d, -dir * r, -r * 0.29), r * 0.22, 0.1, vermilion);
        stroke(
            shift(head, -r, -r * 0.04),
            shift(head, r, -r * 0.27),
            r * 0.37,
            r * 0.28,
            vermilion,
        )
    }
}
pub fn figure(pose: Pose, item: Framing, skin: Skin, w: f32, h: f32) {
    let (s, c) = item.angle.to_radians().sin_cos();
    let u = (h * 0.706 / item.height.max(1.19)).min(w * 0.339 / (item.radius + 0.05));
    let baseline = (h * 0.906).min(h * 0.538 + u * item.height * 0.53);
    let x0 = w * (0.555 + 0.03 * ((1.4 - item.height) / 0.4).clamp(0., 1.));
    let p = pose.map(|[x, y, z]| {
        point(
            x0 + (x as f32 * c - z as f32 * s) * u,
            baseline - y as f32 * u,
        )
    });
    let phase = item.phase;
    for i in 0..3 {
        let x = u * (0.71 - i as f32 * 0.16);
        stroke(
            point(x0 - x, baseline),
            point(x0 + x, baseline),
            u * (0.015 + i as f32 * 0.006),
            0.4,
            faded(INK, 36),
        )
    }
    let head = p[4];
    let sign = if s > 0.2 { -1. } else { 1. };
    if skin == Skin::Ink {
        let reach = if sign > 0. {
            head.x - 3.
        } else {
            w - head.x - 3.
        };
        // Reserve the title column when the head dips into its line in a low pose.
        let safe = if sign > 0. && head.y > 0.25 * h && head.y < 0.73 * h {
            reach - w * 0.305
        } else {
            reach
        };
        ribbon(head, u.min(safe.max(0.) / 1.08), sign, phase)
    }
    let front = (pose[5][0] - pose[9][0]) as f32 * s + (pose[5][2] - pose[9][2]) as f32 * c > 0.;
    let (near, far) = if front { (5, 9) } else { (9, 5) };
    let limb = |ids: &[usize], widths: &[f32], color: Color| {
        for i in 1..ids.len() {
            let (a, b) = (p[ids[i - 1]], p[ids[i]]);
            let (wa, wb) = (widths[i - 1] * u, widths[i] * u);
            match skin {
                Skin::Ink => {
                    stroke(a, b, wa, wb, color);
                    disk(a, wa * 0.49, color);
                    disk(b, wb * 0.48, color);
                    let side = if i % 2 == 0 { -1. } else { 1. };
                    let offset = (b.y - a.y).atan2(b.x - a.x) + FRAC_PI_2;
                    let q = shift(
                        a,
                        wa * 0.61 * offset.cos() * side,
                        wa * 0.61 * offset.sin() * side,
                    );
                    line(q, lerp(q, b, 0.36), 0.87, faded(color, 158));
                    if wa > 7. {
                        let brush = lerp(q, a, 0.35);
                        stroke(
                            lerp(brush, b, 0.18),
                            lerp(brush, b, 0.66),
                            1.1,
                            0.12,
                            faded(PAPER, 52),
                        );
                    }
                }
                Skin::Rig => line(a, b, (u * 0.026).max(2.), color),
                Skin::Chalk | Skin::Mech | Skin::G1 | Skin::Tesla | Skin::Male | Skin::Female => {
                    let width = 0.061 * u;
                    line(a, b, width, color);
                    disk(a, width * 0.5, color);
                    disk(b, width * 0.5, color)
                }
                Skin::Neon => {
                    line(a, b, u * 0.103, faded(color, 32));
                    line(a, b, u * 0.053, faded(color, 92));
                    line(a, b, u * 0.025, color);
                    disk(a, u * 0.013, color);
                    disk(b, u * 0.013, color);
                }
            }
        }
    };
    let color = |idx: usize, on: bool| match skin {
        Skin::Chalk | Skin::Mech | Skin::G1 | Skin::Tesla | Skin::Male | Skin::Female => {
            if on {
                PAPER
            } else {
                rgb(0xbfc6da)
            }
        }
        Skin::Ink => {
            if on {
                rgb(0x141818)
            } else {
                rgb(0x323836)
            }
        }
        Skin::Rig => {
            if idx == 5 {
                rgb(0x4be8c1)
            } else {
                rgb(0xff945c)
            }
        }
        Skin::Neon => {
            if on {
                rgb(0x79faff)
            } else {
                rgb(0xcb9bff)
            }
        }
    };
    let core = if skin == Skin::Ink {
        rgb(0x151917)
    } else {
        rgb(0xd9f7ff)
    };
    for k in [far, near] {
        if k == near {
            limb(&[0, 1, 2, 3, 4], &[0.142, 0.098, 0.134, 0.049, 0.052], core)
        }
        let col = color(k, k == near);
        limb(
            &[2, k, k + 1, k + 2, k + 3],
            &[0.069, 0.078, 0.052, 0.034, 0.022],
            col,
        );
        limb(
            &[0, k + 8, k + 9, k + 10, k + 11],
            &[0.098, 0.109, 0.073, 0.045, 0.028],
            col,
        );
    }
    if skin == Skin::Rig {
        for q in p {
            disk(q, u * 0.026, PAPER)
        }
    }
    let radius = if skin == Skin::Chalk {
        0.135 * u
    } else {
        0.112 * u
    };
    disk(head, radius, core);
    if skin == Skin::Ink {
        stroke(
            shift(head, -radius, -u * 0.01),
            shift(head, radius, -u * 0.025),
            u * 0.029,
            u * 0.04,
            RED,
        );
    } else if skin == Skin::Chalk {
        for x in [-0.29, 0.29] {
            if c > -0.15 {
                let eye = shift(head, radius * (x * c - s * 0.65), 0.);
                line(
                    shift(eye, 0., -radius * 0.15),
                    shift(eye, 0., radius * 0.15),
                    radius * 0.16,
                    INK,
                )
            }
        }
        let q = shift(head, -radius * 0.25, -radius * 1.05);
        let gold = rgb(0xffc451);
        for x in [-0.42, 0., 0.42] {
            stroke(
                shift(q, x * radius * 0.52, 0.),
                shift(q, x * radius, -radius * if x == 0. { 0.68 } else { 0.51 }),
                radius * 0.55,
                0.5,
                gold,
            );
        }
    } else if skin == Skin::Neon {
        disk(head, radius * 0.84, rgb(0x20233d));
        for x in [-0.025, 0.025] {
            let pt = shift(head, (x - 0.045 * s) * u, 0.);
            line(pt, shift(pt, 0., u * 0.035), u * 0.012, core)
        }
    }
}
