//! Paint the paper and mountains once. Only the ink silhouette changes each frame.
use crate::state::{Entry, Skin};
use motion::{
    ffi::{self as rl, Color, Rectangle, Vector2 as V},
    Pose,
};
use std::f32::consts::{FRAC_PI_2, PI, TAU};
pub const fn rgb(c: u32) -> Color {
    Color {
        r: (c >> 16) as u8,
        g: (c >> 8) as u8,
        b: c as u8,
        a: 255,
    }
}
fn faded(mut c: Color, a: u8) -> Color {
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
fn blend(c: Color, b: Color, t: f32) -> Color {
    let ch = |x: u8, y: u8| (x as f32 + (y as f32 - x as f32) * t) as u8;
    Color {
        r: ch(c.r, b.r),
        g: ch(c.g, b.g),
        b: ch(c.b, b.b),
        a: 255,
    }
}
fn noise(seed: &mut u32) -> f32 {
    *seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
    (*seed >> 8) as f32 / 16777216.
}
fn ridge(p: &mut [f32], a: f32, b: f32, amount: f32, seed: &mut u32) {
    let n = p.len() - 1;
    p[0] = a;
    p[n] = b;
    if n > 1 {
        let mid = (a + b) * 0.5 + (noise(seed) - 0.5) * amount;
        ridge(&mut p[..=n / 2], a, mid, amount * 0.56, seed);
        ridge(&mut p[n / 2..], mid, b, amount * 0.56, seed);
    }
}
pub struct Landscape(rl::Texture2D);
impl Drop for Landscape {
    fn drop(&mut self) {
        unsafe { rl::UnloadTexture(self.0) }
    }
}
impl Landscape {
    pub fn new() -> Self {
        const W: usize = 1536;
        const H: usize = 640;
        let mut seed = 43829;
        let mut pixels = vec![PAPER; W * H];
        for (i, color) in pixels.iter_mut().enumerate() {
            let x = (i % W) as f32 / W as f32;
            let y = (i / W) as f32 / H as f32;
            *color = blend(rgb(0xeeeade), rgb(0xfffdf5), y);
            let d = ((x - 0.636) * 2.4).powi(2) + (y - 0.451).powi(2);
            if d < 0.296f32.powi(2) + 0.0009 * noise(&mut seed) {
                *color = blend(
                    rgb(0xc73724),
                    rgb(0xf38458),
                    ((y - 0.12) * 1.4).clamp(0., 1.),
                )
            }
        }
        for k in 0..5 {
            let mut top = vec![0.; W];
            let f = k as f32;
            ridge(
                &mut top,
                0.42 + f * 0.072,
                0.33 + f * 0.089,
                0.21,
                &mut seed,
            );
            for (x, y) in top.iter_mut().enumerate() {
                let tx = x as f32 / W as f32;
                *y += (tx * PI).sin() * (0.34 - f * 0.028);
                let height = *y;
                let stroke = (noise(&mut seed) - 0.5) * 0.054;
                let ink = blend(rgb(0x718881), rgb(0x132f2e), f * 0.25);
                let fog = 0.84 + f * 0.033;
                for row in (height * H as f32) as usize..H {
                    let y = row as f32 / H as f32;
                    let depth = ((fog - y) / (fog - height).max(0.01)).clamp(0., 1.);
                    let px = &mut pixels[row * W + x];
                    *px = blend(*px, ink, (0.29 + 0.152 * f + stroke) * depth * depth);
                }
            }
            if k < 2 {
                continue;
            }
            // Pines fade into the mist below the ridge line.
            for x in (5..W - 5).step_by(4) {
                if noise(&mut seed) < 0.43 || top[x] > 0.824 + f * 0.022 {
                    continue;
                }
                let floor = (top[x] * H as f32) as usize;
                let h = (4. + (noise(&mut seed)).powi(3) * (9. + f * 12.)) as usize;
                for dy in 0..h {
                    let r = ((1. - dy as f32 / h as f32) * noise(&mut seed) * 5.) as usize;
                    for u in x - r..=x + r {
                        let px = &mut pixels[(floor - dy) * W + u];
                        *px = blend(*px, rgb(0x1b3731), 0.11 * f);
                    }
                }
            }
        }
        for c in &mut pixels {
            let grit = ((noise(&mut seed) + noise(&mut seed) - 1.) * 10.) as i8;
            c.r = c.r.saturating_add_signed(grit);
            c.g = c.g.saturating_add_signed(grit);
            c.b = c.b.saturating_add_signed(grit);
        }
        // The upload is synchronous. The Vec owns the backing pixels.
        let image = rl::Image {
            data: pixels.as_mut_ptr().cast(),
            width: W as i32,
            height: H as i32,
            mipmaps: 1,
            format: rl::PixelFormat::PIXELFORMAT_UNCOMPRESSED_R8G8B8A8 as i32,
        };
        unsafe {
            let tex = rl::LoadTextureFromImage(image);
            rl::SetTextureFilter(tex, rl::TextureFilter::TEXTURE_FILTER_BILINEAR as i32);
            Self(tex)
        }
    }
    pub fn paint(&self, w: f32, h: f32, skin: Skin) {
        if skin != Skin::Ink {
            unsafe {
                rl::DrawRectangleGradientV(
                    0,
                    0,
                    w as i32,
                    h as i32,
                    rgb(0x111a28),
                    if skin == Skin::Neon {
                        rgb(0x252453)
                    } else {
                        rgb(0x293f48)
                    },
                )
            }
            for i in -8..=8 {
                let x = w * 0.55 + i as f32 * h * 0.17;
                line(
                    point(x, h * 0.76),
                    point(x + (x - w * 0.55) * 0.8, h),
                    1.,
                    faded(PAPER, 22),
                );
            }
            for y in [0.76, 0.80, 0.85, 0.914, 0.99] {
                line(point(0., y * h), point(w, y * h), 1., faded(PAPER, 20))
            }
            return;
        }
        let ratio = w / h;
        let width = (640. * ratio).min(1536.);
        let height = width / ratio;
        unsafe {
            rl::DrawTexturePro(
                self.0,
                rect(
                    (1536. - width) * 0.636,
                    (640. - height) * 0.451,
                    width,
                    height,
                ),
                rect(0., 0., w, h),
                point(0., 0.),
                0.,
                rgb(0xffffff),
            )
        }
        for (x, y, l) in [
            (0.76, 0.264, 0.023),
            (0.798, 0.212, 0.018),
            (0.837, 0.239, 0.013),
            (0.858, 0.17, 0.009),
        ] {
            let p = point(x * w, y * h);
            for sign in [-1., 1.] {
                stroke(
                    p,
                    shift(p, h * l * sign, -h * l * 0.45),
                    l * h * 0.2,
                    0.3,
                    rgb(0x354542),
                )
            }
        }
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
pub fn preview(item: &Entry, center: V, w: f32, h: f32, selected: bool) {
    let pose = item.clip.sample(item.clip.duration() * item.preview);
    let (s, c) = item.yaw.to_radians().sin_cos();
    let u = (h / item.height.max(1.2)).min(w / (2. * item.radius + 0.12));
    let p = pose.map(|[x, y, z]| {
        shift(
            center,
            (x as f32 * c - z as f32 * s) * u,
            (item.height * 0.5 - y as f32) * u,
        )
    });
    let color = if selected { RED } else { rgb(0x4c554e) };
    for i in 1..21 {
        line(
            p[motion::PARENTS[i] as usize],
            p[i],
            (u * 0.066).max(1.6),
            color,
        )
    }
    disk(p[4], u * 0.125, color)
}
pub fn figure(pose: Pose, item: &Entry, time: f64, angle: f32, skin: Skin, w: f32, h: f32) {
    let (s, c) = angle.to_radians().sin_cos();
    let u = (h * 0.775 / item.height.max(1.27)).min(w * 0.348 / (item.radius + 0.05));
    let baseline = (h * 0.895).min(h * 0.49 + u * item.height * 0.53);
    let x0 = w * 0.57;
    let p = pose.map(|[x, y, z]| {
        point(
            x0 + (x as f32 * c - z as f32 * s) * u,
            baseline - y as f32 * u,
        )
    });
    let phase = (time / item.clip.duration()) as f32;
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
        ribbon(head, u, sign, phase)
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
    let radius = 0.112 * u;
    disk(head, radius, core);
    if skin == Skin::Ink {
        stroke(
            shift(head, -radius, -u * 0.01),
            shift(head, radius, -u * 0.025),
            u * 0.029,
            u * 0.04,
            RED,
        );
    } else if skin == Skin::Neon {
        disk(head, radius * 0.84, rgb(0x20233d));
        for x in [-0.025, 0.025] {
            let pt = shift(head, (x - 0.045 * s) * u, 0.);
            line(pt, shift(pt, 0., u * 0.035), u * 0.012, core)
        }
    }
}
