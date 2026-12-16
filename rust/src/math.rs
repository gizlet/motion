use crate::Vec3;

pub(crate) const X: Vec3 = [1., 0., 0.];
pub(crate) const Y: Vec3 = [0., 1., 0.];
pub(crate) const Z: Vec3 = [0., 0., 1.];

pub(crate) fn add(a: Vec3, b: Vec3) -> Vec3 {
    [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}

pub(crate) fn sub(a: Vec3, b: Vec3) -> Vec3 {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

pub(crate) fn scale(a: Vec3, k: f64) -> Vec3 {
    [a[0] * k, a[1] * k, a[2] * k]
}

pub(crate) fn dot(a: Vec3, b: Vec3) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

fn cross(a: Vec3, b: Vec3) -> Vec3 {
    [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ]
}

pub(crate) fn length(v: Vec3) -> f64 {
    dot(v, v).sqrt()
}

pub(crate) fn normalized(v: Vec3) -> Option<Vec3> {
    let len = length(v);
    if len < 1e-10 || !len.is_finite() {
        None
    } else {
        Some(scale(v, 1. / len))
    }
}

pub(crate) fn lerp(a: Vec3, b: Vec3, t: f64) -> Vec3 {
    add(scale(a, 1. - t), scale(b, t))
}

/// Unit-vector interpolation with a deterministic route through antipodes.
pub(crate) fn slerp(a: Vec3, b: Vec3, t: f64) -> Vec3 {
    if t <= 0. || a == b {
        return a;
    }
    if t >= 1. {
        return b;
    }
    let d = dot(a, b);
    if d > 0.9995 {
        return normalized(lerp(a, b, t)).unwrap_or(a);
    }
    if d < -0.9995 {
        let basis = if a[0].abs() < 0.9 { X } else { Y };
        let mid = normalized(cross(a, basis)).unwrap_or(Z);
        return if t < 0.5 {
            slerp(a, mid, 2. * t)
        } else {
            slerp(mid, b, 2. * t - 1.)
        };
    }
    let angle = d.acos();
    let inv = 1. / angle.sin();
    add(
        scale(a, ((1. - t) * angle).sin() * inv),
        scale(b, (t * angle).sin() * inv),
    )
}
