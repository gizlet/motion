use super::*;

const A: f32 = std::f32::consts::FRAC_1_SQRT_2;
const B: f32 = 0.866_025_4;
const OCT: [[f32; 2]; 8] = [
    [1., 0.],
    [A, A],
    [0., 1.],
    [-A, A],
    [-1., 0.],
    [-A, -A],
    [0., -1.],
    [A, -A],
];
const ROUND: [[f32; 2]; 12] = [
    [1., 0.],
    [B, 0.5],
    [0.5, B],
    [0., 1.],
    [-0.5, B],
    [-B, 0.5],
    [-1., 0.],
    [-B, -0.5],
    [-0.5, -B],
    [0., -1.],
    [0.5, -B],
    [B, -0.5],
];

fn link_style(i: usize, s: &Style) -> (Color, f32) {
    let c = match i {
        5..=8 | 13..=16 => s.left,
        9..=12 | 17..=20 => s.right,
        _ => s.core,
    };
    let r = match i {
        1 | 2 => 0.061,
        3 | 4 => 0.038,
        5 | 9 | 13 | 17 => 0.041,
        14 | 18 => 0.045,
        15 | 19 => 0.038,
        _ => 0.032,
    };
    (c, r * s.size)
}
fn joint_style(i: usize, s: &Style) -> (Color, f32) {
    let (color, r) = match i {
        0 => (s.joint, 0.079),
        2 => (s.core, 0.074),
        1 => (s.core, 0.045),
        3 => (s.joint, 0.034),
        4 => (s.head, 0.122),
        5 | 9 => (s.core, 0.049),
        13 | 17 => (s.joint, 0.054),
        6 | 10 => (s.joint, 0.034),
        7 | 11 => (s.joint, 0.029),
        8 | 12 => (s.hands, 0.037),
        14 | 18 => (s.joint, 0.044),
        15 | 19 => (s.joint, 0.036),
        _ => (s.feet, 0.041),
    };
    (color, r * s.size)
}

fn terminal(i: usize) -> bool {
    matches!(i, 8 | 12 | 16 | 20)
}

#[derive(Copy, Clone)]
struct Vertex {
    p: Vector3,
    c: Color,
}

const PEARL: Color = Color::new(246, 252, 255, 255);
const GLASS: Color = Color::new(9, 23, 46, 255);
const GLOW: Color = Color::new(110, 255, 239, 255);
const UP: Vector3 = Vector3 {
    x: 0.,
    y: 1.,
    z: 0.,
};
const SIDE: Vector3 = Vector3 {
    x: 1.,
    y: 0.,
    z: 0.,
};

fn blend(a: Color, b: Color, f: f32) -> Color {
    let lerp = |x: u8, y: u8| (x as f32 * (1. - f) + y as f32 * f) as u8;
    Color::new(lerp(a.r, b.r), lerp(a.g, b.g), lerp(a.b, b.b), a.a)
}
fn between(a: Vector3, b: Vector3, f: f32) -> Vector3 {
    add(a, scale(sub(b, a), f))
}

// Bake a cool fill, overhead key and narrow rear highlight into vertex colours.
fn lit(p: Vector3, n: Vector3, color: Color) -> Vertex {
    let key = dot(n, xyz(-0.43, 0.81, 0.398)).max(0.);
    let rim = dot(n, xyz(0.62, 0.44, -0.65)).max(0.);
    let spec = dot(n, xyz(-0.32, 0.62, 0.715)).max(0.);
    let shine = spec * spec * spec * spec;
    let reflection = 45. * rim * rim * rim + 46. * shine * shine * shine * shine;
    let l = if color.r == GLOW.r && color.g == GLOW.g && color.b == GLOW.b {
        1.3
    } else {
        0.777 + 0.121 * n.y + 0.20 * key
    };
    let v = |channel: u8, k: f32| (channel as f32 * l * k + reflection) as u8;
    Vertex {
        p,
        c: Color::new(v(color.r, 0.96), v(color.g, 1.), v(color.b, 1.07), color.a),
    }
}

// A radial cross section, with a stable local x-axis supplied by the part.
fn section(axis: Vector3, x: Vector3) -> (Vector3, Vector3) {
    let v = unit(cross(axis, x)).unwrap_or_else(|| {
        let fallback = if axis.y.abs() > 0.95 { SIDE } else { UP };
        unit(cross(axis, fallback)).unwrap_or(SIDE)
    });
    (cross(v, axis), v)
}

struct Painter<F> {
    tri: F,
    size: f32,
}
impl<F: FnMut(Vertex, Vertex, Vertex)> Painter<F> {
    fn band<const N: usize>(&mut self, a: &[Vertex; N], b: &[Vertex; N]) {
        for i in 0..N {
            let j = (i + 1) % N;
            (self.tri)(a[i], a[j], b[j]);
            (self.tri)(a[i], b[j], b[i]);
        }
    }

    fn link(&mut self, a: Vector3, b: Vector3, start: f32, end: f32, c: Color) {
        let Some(axis) = unit(sub(b, a)) else { return };
        let (x, y) = section(axis, SIDE);
        let ring = OCT.map(|[u, v]| add(scale(x, u), scale(y, v)));
        let first = ring.map(|n| lit(add(a, scale(n, start * self.size)), n, c));
        let last = ring.map(|n| lit(add(b, scale(n, end * self.size)), n, c));
        self.band(&first, &last);
    }

    fn oval(
        &mut self,
        center: Vector3,
        axis: Vector3,
        hint: Vector3,
        radii: [f32; 3],
        color: Color,
    ) {
        self.rounded(
            center,
            axis,
            hint,
            radii,
            color,
            &OCT,
            &[[A, -A], [1., 0.], [A, A]],
        );
    }

    #[allow(clippy::too_many_arguments)]
    fn rounded<const N: usize>(
        &mut self,
        center: Vector3,
        axis: Vector3,
        hint: Vector3,
        radii: [f32; 3],
        color: Color,
        ring: &[[f32; 2]; N],
        rows: &[[f32; 2]],
    ) {
        let (x, y) = section(axis, hint);
        let [w, d, h] = radii.map(|r| r * self.size);
        let pole = |k| lit(add(center, scale(axis, k * h)), scale(axis, k), color);
        let mut prev = [pole(-1.); N];
        for (row, &[r, t]) in rows.iter().enumerate() {
            let next = ring.map(|[a, b]| {
                let n = add(add(scale(x, a * r), scale(y, b * r)), scale(axis, t));
                let p = add(
                    center,
                    add(
                        add(scale(x, w * a * r), scale(y, d * b * r)),
                        scale(axis, t * h),
                    ),
                );
                lit(p, n, color)
            });
            if row == 0 {
                for i in 0..N {
                    (self.tri)(prev[i], next[(i + 1) % N], next[i]);
                }
            } else {
                self.band(&prev, &next)
            }
            prev = next;
        }
        let end = pole(1.);
        for i in 0..N {
            (self.tri)(prev[i], prev[(i + 1) % N], end)
        }
    }

    // The visor is a curved panel on the helmet. Inset eyes follow the same
    // meridians so the details stay on the surface at every viewing angle.
    fn helmet(&mut self, center: Vector3, up: Vector3, side: Vector3, s: &Style) {
        let (x, back) = section(up, side);
        let z = scale(back, -1.);
        let k = self.size;
        let pt = |a: f32, b: f32, c: f32| {
            add(
                center,
                scale(add(add(scale(x, a), scale(up, b)), scale(z, c)), k),
            )
        };
        self.rounded(
            center,
            up,
            x,
            [0.123, 0.126, 0.134],
            s.head,
            &HELM,
            &[
                [0.383, -0.924],
                [A, -A],
                [0.924, -0.383],
                [1., 0.],
                [0.924, 0.383],
                [A, A],
                [0.383, 0.924],
            ],
        );
        let glass = Color {
            a: s.head.a,
            ..blend(GLASS, s.joint, 0.15)
        };
        let panel = |a: f32, b: f32| {
            let (sn, cs) = a.sin_cos();
            let trim = 1. - 0.50 * ((a.abs() / 1.36).powi(6));
            let h = -0.013 + 0.013 * sn * sn + b * trim * 0.064;
            let r = (1. - (h / 0.15).powi(2)).sqrt();
            let p = pt(0.128 * r * sn, h, 0.136 * r * cs);
            let c = blend(
                glass,
                Color::new(76, 121, 155, 255),
                0.8 * b.max(0.) + 0.14 * sn.abs(),
            );
            Vertex { p, c }
        };
        let mut strip = [Vertex {
            p: center,
            c: glass,
        }; 17];
        for (j, t) in [-1., -0.67, 0., 0.62, 0.90, 1.].into_iter().enumerate() {
            let next = std::array::from_fn(|i| panel((i as f32 - 8.) * 0.17, t));
            if j > 0 {
                for i in 0..16 {
                    (self.tri)(strip[i], strip[i + 1], next[i + 1]);
                    (self.tri)(strip[i], next[i + 1], next[i]);
                }
            }
            strip = next;
        }
        for sign in [-1., 1.] {
            let accent = if sign > 0. { s.left } else { s.right };
            let normal = add(scale(z, 0.93), scale(x, sign * 0.368));
            let eye = pt(sign * 0.047, -0.009, 0.127);
            self.oval(
                eye,
                normal,
                up,
                [0.028, 0.014, 0.008],
                Color::new(21, 184, 199, s.head.a),
            );
            self.oval(
                add(eye, scale(normal, 0.005 * k)),
                normal,
                up,
                [0.023, 0.010, 0.006],
                Color {
                    a: s.head.a,
                    ..GLOW
                },
            );
            self.oval(
                pt(sign * 0.12, 0., -0.008),
                x,
                up,
                [0.043, 0.041, 0.012],
                s.joint,
            );
            self.oval(
                pt(sign * 0.128, 0., -0.008),
                x,
                up,
                [0.032, 0.031, 0.010],
                accent,
            );
            self.oval(
                pt(sign * 0.135, 0., -0.008),
                x,
                up,
                [0.018, 0.017, 0.006],
                s.head,
            );
        }
    }

    // Cross sections run from the heel to the toe. Each has a bevelled
    // sole and a domed upper. Shared positions keep the colour seams clean.
    fn shoe(
        &mut self,
        ankle: Vector3,
        toe: Vector3,
        axis: Vector3,
        hips: Vector3,
        c: Color,
        s: &Style,
    ) {
        let x = unit(cross(UP, axis)).unwrap_or(hips);
        let y = unit(cross(axis, x)).unwrap_or(UP);
        let silhouette = [
            (1., 0.),
            (0.75, 0.79),
            (0., 1.),
            (-0.75, 0.79),
            (-1., 0.),
            (-0.97, -0.38),
            (-0.72, -0.57),
            (0.72, -0.57),
            (0.97, -0.38),
        ];
        let sections = [
            (-0.34, 0.032, 0.042, -0.014),
            (-0.19, 0.052, 0.068, -0.019),
            (0.23, 0.057, 0.073, -0.021),
            (0.47, 0.056, 0.054, -0.015),
            (0.61, 0.058, 0.050, -0.011),
            (0.96, 0.053, 0.039, 0.001),
            (1.19, 0.035, 0.028, 0.012),
            (1.26, 0.014, 0.018, 0.016),
        ];
        let mut last = [Vertex { p: ankle, c }; 9];
        let k = self.size;
        for (j, (t, w, h, lift)) in sections.into_iter().enumerate() {
            let center = add(between(ankle, toe, t), scale(y, lift * k));
            let next = silhouette.map(|(a, b)| {
                add(
                    center,
                    scale(
                        add(
                            scale(x, w * a),
                            scale(y, b * if b < 0. { 0.081 } else { h }),
                        ),
                        k,
                    ),
                )
            });
            for i in 0..9 {
                let a = (i + 1) % 9;
                let col = if i >= 5 {
                    s.joint
                } else if i == 4 || i == 8 || j == 4 {
                    c
                } else {
                    s.feet
                };
                let n = |ix: usize| {
                    let (u, v) = silhouette[ix];
                    unit(add(scale(x, u), scale(y, 1.45 * v))).unwrap_or(y)
                };
                let b0 = lit(next[i], n(i), col);
                let b1 = lit(next[a], n(a), col);
                if j == 0 || j + 1 == sections.len() {
                    let hub = lit(center, scale(axis, if j == 0 { -1. } else { 1. }), col);
                    if j == 0 {
                        (self.tri)(hub, b1, b0)
                    } else {
                        (self.tri)(hub, b0, b1)
                    }
                }
                if j > 0 {
                    let a0 = lit(last[i].p, n(i), col);
                    let a1 = lit(last[a].p, n(a), col);
                    (self.tri)(a0, a1, b1);
                    (self.tri)(a0, b1, b0);
                }
            }
            last = next.map(|p| Vertex { p, c });
        }
    }

    fn trunk(&mut self, p: &WorldPose, s: &Style, side: Vector3) {
        let axis = unit(sub(p[2], p[1])).unwrap_or(UP);
        let (x, back) = section(axis, side);
        let k = self.size;
        let hips = unit(sub(p[13], p[17])).unwrap_or(side);
        let waist = unit(sub(p[1], p[0])).unwrap_or(axis);
        self.oval(p[0], hips, waist, [0.077, 0.076, 0.132], s.joint);
        self.link(p[0], p[1], 0.069, 0.059, s.joint);
        self.link(
            between(p[0], p[1], 0.30),
            between(p[0], p[1], 0.41),
            0.073,
            0.070,
            blend(s.core, s.joint, 0.2),
        );
        self.link(p[1], p[2], 0.06, 0.082, s.joint);
        self.oval(p[1], waist, side, [0.063, 0.063, 0.065], s.joint);
        self.link(p[2], p[3], 0.052, 0.039, s.joint);
        self.link(p[3], p[4], 0.039, 0.04, s.joint);
        self.link(
            between(p[2], p[3], 0.59),
            between(p[2], p[3], 0.75),
            0.063,
            0.061,
            s.core,
        );
        // A smooth, elliptical chest with a narrow lower edge and shoulder yoke.
        let sections = [
            (-0.08, 0.062, 0.060, -0.42),
            (0.04, 0.078, 0.07, -0.20),
            (0.58, 0.121, 0.095, -0.13),
            (0.91, 0.15, 0.093, 0.06),
            (1.045, 0.142, 0.079, 0.52),
            (1.14, 0.058, 0.050, 0.98),
        ];
        let mut prev = [Vertex { p: p[1], c: s.core }; 12];
        for (row, (t, w, d, tilt)) in sections.into_iter().enumerate() {
            let center = between(p[1], p[2], t);
            let ring = ROUND.map(|[a, b]| {
                let n = unit(add(
                    add(scale(x, a * 0.75), scale(back, b)),
                    scale(axis, tilt),
                ))
                .unwrap_or(axis);
                let v = add(center, scale(add(scale(x, a * w), scale(back, b * d)), k));
                lit(v, n, if row == 0 { s.joint } else { s.core })
            });
            if row > 0 {
                self.band(&prev, &ring)
            }
            prev = ring;
        }
        let front = scale(back, -1.);
        let badge = add(between(p[1], p[2], 0.73), scale(front, 0.095 * k));
        self.oval(badge, front, x, [0.032, 0.032, 0.009], s.joint);
        self.oval(
            add(badge, scale(front, 0.006 * k)),
            front,
            x,
            [0.019, 0.019, 0.008],
            s.left,
        );
    }
}

const HELM: [[f32; 2]; 16] = [
    [1., 0.],
    [0.9238795, 0.38268343],
    [A, A],
    [0.38268343, 0.9238795],
    [0., 1.],
    [-0.38268343, 0.9238795],
    [-A, A],
    [-0.9238795, 0.38268343],
    [-1., 0.],
    [-0.9238795, -0.38268343],
    [-A, -A],
    [-0.38268343, -0.9238795],
    [0., -1.],
    [0.38268343, -0.9238795],
    [A, -A],
    [0.9238795, -0.38268343],
];

fn geometry(p: &WorldPose, s: &Style, triangle: impl FnMut(Vertex, Vertex, Vertex)) {
    let mut r = Painter {
        tri: triangle,
        size: s.size,
    };
    let side = unit(sub(p[5], p[9])).unwrap_or(SIDE);
    let hips = unit(sub(p[13], p[17])).unwrap_or(side);
    let up = unit(sub(p[4], p[3])).unwrap_or(UP);
    let head_side = unit(add(side, scale(hips, 0.62))).unwrap_or(side);
    r.trunk(p, s, side);
    r.helmet(p[4], up, head_side, s);
    for (a, b, c) in [(5, 13, s.left), (9, 17, s.right)] {
        r.link(p[2], p[a], 0.029, 0.029, s.joint);
        r.link(p[0], p[b], 0.069, 0.052, s.joint);
        for (j, w) in [(a, 0.041), (b, 0.051)] {
            let (u, v, d, e) = (p[j], p[j + 1], p[j + 2], p[j + 3]);
            let upper = unit(sub(v, u)).unwrap_or(UP);
            let lower = unit(sub(d, v)).unwrap_or(UP);
            let axis = unit(sub(e, d)).unwrap_or(UP);
            let mid = blend(s.joint, s.core, 0.27);
            r.link(u, between(u, v, 0.208), w * 0.91, w * 0.96, s.joint);
            r.link(
                between(u, v, 0.24),
                between(u, v, 0.887),
                w * 0.949,
                w * 0.712,
                mid,
            );
            r.link(between(u, v, 0.887), v, w * 0.712, w * 0.67, s.joint);
            r.oval(
                u,
                upper,
                side,
                [w * 1.24, w * 1.24, w * 1.34],
                if j == a { s.core } else { s.joint },
            );
            r.link(
                between(u, v, 0.18),
                between(u, v, 0.26),
                w * 1.00,
                w * 0.97,
                c,
            );
            r.oval(v, upper, side, [w, w, w], s.joint);
            r.link(v, d, 0.76 * w, 0.62 * w, mid);
            let at = |t| between(v, d, t);
            r.link(at(0.11), at(0.20), 0.77 * w, 1.04 * w, s.core);
            r.link(
                at(0.20),
                at(0.30),
                1.04 * w,
                1.06 * w,
                blend(c, PEARL, 0.24),
            );
            r.link(at(0.30), at(0.76), 1.06 * w, 0.79 * w, c);
            r.link(at(0.76), at(0.83), 0.79 * w, 0.68 * w, s.core);
            r.oval(d, lower, side, [0.78 * w, 0.78 * w, 0.81 * w], s.joint);
            let half = dot(sub(e, d), sub(e, d)).sqrt() * 0.5 / s.size;
            if j == a {
                r.oval(
                    between(d, e, 0.54),
                    axis,
                    side,
                    [0.041, 0.042, half + 0.015],
                    s.hands,
                );
                r.oval(
                    between(d, e, 0.83),
                    axis,
                    side,
                    [0.036, 0.037, 0.039],
                    s.joint,
                );
                r.link(between(d, e, 0.19), between(d, e, 0.34), 0.038, 0.042, c);
            } else {
                r.shoe(d, e, axis, hips, c, s);
            }
        }
    }
}

/// Submit a shaded stick figure to the current 3D pass.
///
/// # Safety
///
/// Call on the render thread between raylib's `BeginMode3D` and `EndMode3D`.
/// Do not call inside a manually opened rlgl batch.
pub unsafe fn draw_3d(world: &WorldPose, style: &Style) {
    if !style.size.is_finite() || style.size <= 0. {
        return;
    }
    // SAFETY: the caller owns the active render context. Every primitive
    // consists of three vertices and the batch is closed before returning.
    unsafe {
        ffi::rlBegin(ffi::RL_TRIANGLES as i32);
        geometry(world, style, |a, b, c| {
            for v in [a, b, c] {
                ffi::rlColor4ub(v.c.r, v.c.g, v.c.b, v.c.a);
                ffi::rlVertex3f(v.p.x, v.p.y, v.p.z);
            }
        });
        ffi::rlEnd();
    }
}

fn visible(p: Vector2) -> bool {
    p.x.is_finite() && p.y.is_finite()
}

fn geometry_2d(
    screen: &ScreenPose,
    ppm: f32,
    s: &Style,
    mut triangle: impl FnMut(Vector2, Vector2, Vector2, Color),
) {
    for i in 1..JOINT_COUNT {
        let a = screen[PARENTS[i] as usize];
        let b = screen[i];
        if !visible(a) || !visible(b) {
            continue;
        }
        let (color, r) = if terminal(i) {
            joint_style(i, s)
        } else {
            link_style(i, s)
        };
        let (dx, dy) = (b.x - a.x, b.y - a.y);
        let d = (dx * dx + dy * dy).sqrt();
        if d <= 1e-6 {
            continue;
        }
        let k = r * ppm / d;
        let color = match i {
            1 | 3 | 4 | 13 | 17 => s.joint,
            6 | 10 | 14 | 18 => blend(s.joint, s.core, 0.25),
            2 | 5 | 9 => s.core,
            _ => color,
        };
        let edge = |p: Vector2, f: f32| xy(p.x - f * dy * k, p.y + f * dx * k);
        let w = if i == 2 { 2.01 } else { 1. };
        triangle(edge(a, 1.), edge(b, w), edge(b, -w), color);
        triangle(edge(a, 1.), edge(b, -w), edge(a, -1.), color);
    }
    for (i, &p) in screen.iter().enumerate() {
        if !visible(p) {
            continue;
        }
        let (color, r) = joint_style(i, s);
        let rx = r * ppm;
        let ry = if i == 4 { rx * 1.10 } else { rx };
        let mut ellipse = |q: Vector2, rx: f32, ry: f32, c: Color| {
            let mut prev = xy(q.x + rx, q.y);
            for [x, y] in HELM.into_iter().skip(1).chain([HELM[0]]) {
                let next = xy(q.x + x * rx, q.y + y * ry);
                triangle(q, next, prev, c);
                prev = next;
            }
        };
        ellipse(p, rx, ry, color);
        if i == 4 {
            let visor = xy(p.x, p.y + ry * 0.09);
            ellipse(
                visor,
                rx * 0.94,
                ry * 0.48,
                Color {
                    a: s.head.a,
                    ..GLASS
                },
            );
            for side in [-1., 1.] {
                ellipse(
                    xy(visor.x + side * rx * 0.38, visor.y),
                    rx * 0.093,
                    ry * 0.186,
                    Color {
                        a: s.head.a,
                        ..GLOW
                    },
                );
            }
        }
    }
}

/// Draw a projected pose using a constant number of pixels per metre for radii.
/// Non-finite points and links touching them are skipped.
///
/// # Safety
///
/// Run on the render thread in a live raylib 2D drawing pass, outside a
/// manually opened rlgl batch.
pub unsafe fn draw_2d(screen: &ScreenPose, ppm: f32, style: &Style) {
    if !ppm.is_finite() || ppm <= 0. || !style.size.is_finite() || style.size <= 0. {
        return;
    }
    // SAFETY: the caller provides a live drawing context.
    unsafe {
        ffi::rlBegin(ffi::RL_TRIANGLES as i32);
        geometry_2d(screen, ppm, style, |a, b, c, color| {
            ffi::rlColor4ub(color.r, color.g, color.b, color.a);
            for v in [a, b, c] {
                ffi::rlVertex2f(v.x, v.y);
            }
        });
        ffi::rlEnd();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn triangles_have_correct_winding_and_fit_the_budget() {
        let pose = std::array::from_fn(|i| xyz(i as f32 * 0.17, i as f32 * 0.12, i as f32 * 0.06));
        let mut count = 0;
        geometry(&pose, &Style::default(), |a, b, c| {
            let normal = cross(sub(b.p, a.p), sub(c.p, a.p));
            assert!(dot(normal, normal) > 1e-15);
            count += 1;
        });
        assert_eq!(count, 3000);
        count = 0;
        geometry_2d(
            &project_2d(&pose, xy(0., 0.), 100.),
            100.,
            &Style::default(),
            |a, b, c, _| {
                let twice_area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
                assert!(twice_area < 0.);
                count += 1;
            },
        );
        assert_eq!(count, 424);
    }

    #[test]
    fn solid_normals_point_outward() {
        let center = xyz(0., 0., 0.);
        let dir = unit(xyz(0.75, -0.22, 0.37)).unwrap();
        let mut check = |a: Vertex, b: Vertex, c: Vertex| {
            let normal = cross(sub(b.p, a.p), sub(c.p, a.p));
            assert!(dot(normal, a.p) > 0.);
        };
        let mut renderer = Painter {
            tri: &mut check,
            size: 1.,
        };
        renderer.oval(
            center,
            dir,
            xyz(1., 0., 0.),
            [0.06, 0.07, 0.12],
            Color::WHITE,
        );
        renderer.link(
            scale(dir, -0.2),
            scale(dir, 0.2),
            0.035,
            0.029,
            Color::WHITE,
        );
    }

    #[test]
    fn hidden_or_coincident_joints_do_not_emit_bad_vertices() {
        let mut screen = [xy(40., 80.); JOINT_COUNT];
        screen[5] = xy(f32::NAN, f32::NAN);
        let mut count = 0;
        geometry_2d(&screen, 90., &Style::default(), |a, b, c, _| {
            assert!(visible(a) && visible(b) && visible(c));
            count += 1;
        });
        assert_eq!(count, 23 * 16);
        geometry(
            &[xyz(0., 0., 0.); JOINT_COUNT],
            &Style::default(),
            |a, b, c| {
                for v in [a, b, c] {
                    assert!(dot(v.p, v.p).is_finite())
                }
            },
        );
    }
}
