#![doc = include_str!("../README.md")]
#![deny(unsafe_op_in_unsafe_fn)]

pub use figure_motion::*;
pub use raylib_sys as ffi;

use ffi::{Camera3D, Color, Vector2, Vector3};
mod draw;
pub use draw::{draw_2d, draw_3d};

pub type WorldPose = [Vector3; JOINT_COUNT];
pub type ScreenPose = [Vector2; JOINT_COUNT];

/// Translate, turn around +Y (radians), and uniformly scale a figure.
#[derive(Clone, Copy, Debug)]
pub struct Transform {
    pub position: Vector3,
    pub yaw: f32,
    pub scale: f32,
}

impl Default for Transform {
    fn default() -> Self {
        Self {
            position: xyz(0., 0., 0.),
            yaw: 0.,
            scale: 1.,
        }
    }
}

/// Colours and thickness, independent of the animation data.
#[derive(Clone, Copy, Debug)]
pub struct Style {
    pub left: Color,
    pub right: Color,
    pub core: Color,
    pub joint: Color,
    pub head: Color,
    pub hands: Color,
    pub feet: Color,
    /// Multiplier for all radii. Use the actor scale for uniform resizing.
    pub size: f32,
}

impl Default for Style {
    fn default() -> Self {
        Self {
            left: Color::new(32, 219, 185, 255),
            right: Color::new(255, 108, 76, 255),
            core: Color::new(226, 238, 249, 255),
            joint: Color::new(35, 53, 79, 255),
            head: Color::new(241, 248, 255, 255),
            hands: Color::new(204, 224, 242, 255),
            feet: Color::new(229, 240, 253, 255),
            size: 1.,
        }
    }
}

// Keep all transform and picking arithmetic in Rust so it can run without a
// live graphics context or a particular set of exported raymath symbols.
fn xy(x: f32, y: f32) -> Vector2 {
    Vector2 { x, y }
}
fn xyz(x: f32, y: f32, z: f32) -> Vector3 {
    Vector3 { x, y, z }
}
fn dot(a: Vector3, b: Vector3) -> f32 {
    a.x * b.x + a.y * b.y + a.z * b.z
}
fn add(a: Vector3, b: Vector3) -> Vector3 {
    xyz(a.x + b.x, a.y + b.y, a.z + b.z)
}
fn sub(a: Vector3, b: Vector3) -> Vector3 {
    xyz(a.x - b.x, a.y - b.y, a.z - b.z)
}
fn scale(a: Vector3, k: f32) -> Vector3 {
    xyz(a.x * k, a.y * k, a.z * k)
}
fn cross(a: Vector3, b: Vector3) -> Vector3 {
    xyz(
        a.y * b.z - a.z * b.y,
        a.z * b.x - a.x * b.z,
        a.x * b.y - a.y * b.x,
    )
}
fn unit(a: Vector3) -> Option<Vector3> {
    let norm = dot(a, a).sqrt();
    (norm > 1e-8 && norm.is_finite()).then(|| scale(a, norm.recip()))
}

/// Transform every joint about the clip origin. A positive quarter turn faces +X.
pub fn world_pose(pose: &Pose, transform: Transform) -> WorldPose {
    let (sin, cos) = transform.yaw.sin_cos();
    pose.map(|v| {
        let [x, y, z] = v.map(|v| v as f32);
        add(
            transform.position,
            scale(
                xyz(cos * x + sin * z, y, cos * z - sin * x),
                transform.scale,
            ),
        )
    })
}

/// Build a rigid raylib transform on the bone ending at `child_idx`.
///
/// Local +Y points from parent to child. Local +Z follows the component of
/// the world-space `hint` perpendicular to +Y. A zero or parallel hint falls
/// back to world +Z, or +X for segments nearly parallel to +Z. Pass the
/// previous frame's +Z as the hint to preserve twist through such poses.
///
/// `fraction` places the origin at the parent (0), child (1), or anywhere
/// along the line, including beyond either joint. Returns `None` for the
/// pelvis, an invalid index, a collapsed segment, or a non-finite position.
pub fn bone_matrix(
    world: &WorldPose,
    child_idx: usize,
    hint: Vector3,
    fraction: f32,
) -> Option<ffi::Matrix> {
    let &parent = PARENTS.get(child_idx)?;
    let start = *world.get(parent as usize)?;
    let delta = sub(world[child_idx], start);
    let y = unit(delta)?;
    let x = unit(hint)
        .and_then(|z| {
            let side = cross(y, z);
            if dot(side, side) < 1e-10 {
                None
            } else {
                unit(side)
            }
        })
        .or_else(|| {
            let fallback = if y.z.abs() > 0.95 {
                xyz(1., 0., 0.)
            } else {
                xyz(0., 0., 1.)
            };
            unit(cross(y, fallback))
        })?;
    let z = cross(x, y);
    let p = add(start, scale(delta, fraction));
    if !p.x.is_finite() || !p.y.is_finite() || !p.z.is_finite() {
        return None;
    }
    // raylib stores fields in row order but numbers them by column.
    Some(ffi::Matrix {
        m0: x.x,
        m4: y.x,
        m8: z.x,
        m12: p.x,
        m1: x.y,
        m5: y.y,
        m9: z.y,
        m13: p.y,
        m2: x.z,
        m6: y.z,
        m10: z.z,
        m14: p.z,
        m3: 0.,
        m7: 0.,
        m11: 0.,
        m15: 1.,
    })
}

/// Orthographic view looking along -Z. The origin is where (0, 0) lands in pixels.
pub fn project_2d(world: &WorldPose, origin: Vector2, ppm: f32) -> ScreenPose {
    world.map(|p| xy(origin.x + p.x * ppm, origin.y - p.y * ppm))
}

/// Project into a raylib viewport. Points behind the eye and invalid camera
/// configurations return a pair of NaNs, skipped by picking and 2D drawing.
pub fn project_camera(world: &WorldPose, camera: Camera3D, width: i32, height: i32) -> ScreenPose {
    let hidden = xy(f32::NAN, f32::NAN);
    let Some(forward) = unit(sub(camera.target, camera.position)) else {
        return [hidden; JOINT_COUNT];
    };
    let Some(right) = unit(cross(forward, camera.up)) else {
        return [hidden; JOINT_COUNT];
    };
    let up = cross(right, forward);
    let ortho = camera.projection == ffi::CameraProjection::CAMERA_ORTHOGRAPHIC as i32;
    if width <= 0
        || height <= 0
        || !camera.fovy.is_finite()
        || camera.fovy <= 0.
        || (!ortho && camera.fovy >= 180.)
    {
        return [hidden; JOINT_COUNT];
    }
    let span = if ortho {
        camera.fovy
    } else {
        2. * (0.5 * camera.fovy.to_radians()).tan()
    };
    let factor = height as f32 / span;
    world.map(|p| {
        let rel = sub(p, camera.position);
        let depth = dot(rel, forward);
        if depth <= 1e-6 {
            return hidden;
        }
        let k = if ortho { factor } else { factor / depth };
        xy(
            width as f32 * 0.5 + k * dot(rel, right),
            height as f32 * 0.5 - k * dot(rel, up),
        )
    })
}

/// Index of the closest projected joint within a pixel radius. The lower
/// index wins exact ties. Hidden or non-finite points cannot be selected.
pub fn pick_joint(screen: &ScreenPose, cursor: Vector2, radius: f32) -> Option<usize> {
    if !radius.is_finite() || radius < 0. {
        return None;
    }
    let mut best = None;
    let mut distance = radius * radius;
    for (i, p) in screen.iter().enumerate() {
        let (dx, dy) = (p.x - cursor.x, p.y - cursor.y);
        let d = dx * dx + dy * dy;
        if d.is_finite() && (d < distance || (best.is_none() && d == distance)) {
            best = Some(i);
            distance = d;
        }
    }
    best
}

/// First joint sphere that a world-space ray hits. Radius uses world units.
pub fn pick_ray(world: &WorldPose, ray: ffi::Ray, radius: f32) -> Option<usize> {
    let direction = unit(ray.direction)?;
    if !radius.is_finite() || radius < 0. {
        return None;
    }
    let mut best = None;
    let mut distance = f32::INFINITY;
    for (i, p) in world.iter().enumerate() {
        let offset = sub(*p, ray.position);
        let along = dot(offset, direction);
        let lateral = sub(offset, scale(direction, along));
        let d = radius * radius - dot(lateral, lateral);
        if d >= 0. && along + d.sqrt() >= 0. {
            let entry = (along - d.sqrt()).max(0.);
            if entry < distance {
                best = Some(i);
                distance = entry;
            }
        }
    }
    best
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::f32::consts::FRAC_PI_2;

    fn close(a: f32, b: f32) {
        assert!((a - b).abs() < 1e-4, "{a} != {b}");
    }

    #[test]
    fn placement_and_planar_projection() {
        let mut pose = [[0.; 3]; JOINT_COUNT];
        pose[4] = [1., 2., 3.];
        let world = world_pose(
            &pose,
            Transform {
                position: xyz(-1., 0.5, 2.),
                yaw: FRAC_PI_2,
                scale: 2.,
            },
        );
        close(world[4].x, 5.);
        close(world[4].y, 4.5);
        close(world[4].z, 0.);
        let screen = project_2d(&world, xy(50., 100.), 10.);
        close(screen[4].x, 100.);
        close(screen[4].y, 55.);
        assert_eq!(pick_joint(&screen, xy(100., 58.), 3.), Some(4));
        assert_eq!(pick_joint(&screen, xy(100., 58.), 2.99), None);
        assert_eq!(pick_joint(&screen, screen[0], 0.), Some(0));
    }

    #[test]
    fn project_both_camera_types_and_reject_points_behind() {
        let mut camera = Camera3D {
            position: xyz(0., 0., 2.),
            target: xyz(0., 0., 0.),
            up: xyz(0., 1., 0.),
            fovy: 90.,
            projection: 0,
        };
        let mut world = [xyz(0., 0., 3.); JOINT_COUNT];
        world[4] = xyz(1., 1., 0.);
        let screen = project_camera(&world, camera, 800, 600);
        close(screen[4].x, 550.);
        close(screen[4].y, 150.);
        assert!(screen[0].x.is_nan());
        assert_eq!(pick_joint(&screen, xy(550., 150.), 1.), Some(4));
        camera.projection = ffi::CameraProjection::CAMERA_ORTHOGRAPHIC as i32;
        camera.fovy = 2.;
        let screen = project_camera(&world, camera, 800, 600);
        close(screen[4].x, 700.);
        close(screen[4].y, 0.);
        camera.target = camera.position;
        assert!(project_camera(&world, camera, 800, 600)
            .iter()
            .all(|p| p.x.is_nan()));
    }

    #[test]
    fn attachments_preserve_handedness_and_convert_local_points() {
        let mut world = [xyz(0., 0., 0.); JOINT_COUNT];
        world[6] = xyz(-3., 1., 2.);
        world[7] = xyz(-1., 1., 2.);
        let hint = xyz(0.7, 0., 1.);
        let m = bone_matrix(&world, 7, hint, 0.25).unwrap();
        let x = xyz(m.m0, m.m1, m.m2);
        let y = xyz(m.m4, m.m5, m.m6);
        let z = xyz(m.m8, m.m9, m.m10);
        close(dot(cross(x, y), z), 1.);
        assert_eq!(x, xyz(0., -1., 0.));
        assert_eq!(y, xyz(1., 0., 0.));
        assert_eq!(z, xyz(0., 0., 1.));
        assert_eq!(xyz(m.m12, m.m13, m.m14), xyz(-2.5, 1., 2.));
        // Compare against raymath's interpretation of the matrix on desktop.
        #[cfg(not(feature = "gizlet-os"))]
        assert_eq!(xyz(0., 1., 0.).transform(m), xyz(-1.5, 1., 2.));
    }

    #[test]
    fn attachments_handle_invalid_bones_and_parallel_hints() {
        let mut world = [xyz(0., 0., 0.); JOINT_COUNT];
        let hint = xyz(0., 0., 1.);
        assert!(bone_matrix(&world, 0, hint, 0.).is_none());
        assert!(bone_matrix(&world, 21, hint, 0.).is_none());
        assert!(bone_matrix(&world, 1, hint, 0.).is_none());
        world[1] = hint;
        assert!(bone_matrix(&world, 1, hint, f32::NAN).is_none());
        for z in [hint, xyz(0., 0., 0.), xyz(0., 0., -1.)] {
            let m = bone_matrix(&world, 1, z, 1.5).unwrap();
            close(m.m8, 1.);
            close(m.m14, 1.5);
        }
    }

    #[test]
    fn ray_picking_preserves_front_to_back_order() {
        let mut world = [xyz(0., 0., -1.); JOINT_COUNT];
        world[7] = xyz(0.02, 0., 1.);
        world[3] = xyz(0.01, 0., 2.);
        let mut ray = ffi::Ray {
            position: xyz(0., 0., 0.),
            direction: xyz(0., 0., 1.5),
        };
        assert_eq!(pick_ray(&world, ray, 0.03), Some(7));
        assert_eq!(pick_ray(&world, ray, 0.015), Some(3));
        assert_eq!(pick_ray(&world, ray, 0.005), None);
        ray.direction = xyz(0., 0., 0.);
        assert_eq!(pick_ray(&world, ray, 0.03), None);
    }
}
