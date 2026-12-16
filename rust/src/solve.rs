use crate::{math::*, Pose, Vec3, JOINT_COUNT, PARENTS};

#[derive(Copy, Clone, Default)]
pub(crate) struct Contact {
    pub target: Vec3,
    pub weight: f64,
}

impl Contact {
    pub fn new(pin: Option<Vec3>) -> Self {
        match pin {
            Some(target) => Self { target, weight: 1. },
            None => Self::default(),
        }
    }

    fn mix(self, other: Self, t: f64) -> Self {
        let a = (1. - t) * self.weight;
        let b = t * other.weight;
        let weight = a + b;
        if weight == 0. {
            return Self::default();
        }
        Self {
            target: lerp(self.target, other.target, b / weight),
            weight,
        }
    }
}

#[derive(Copy, Clone)]
pub(crate) struct State {
    pub root: Vec3,
    pub dirs: [Vec3; JOINT_COUNT - 1],
    pub contacts: [Contact; 2],
}

impl State {
    // Resolve the pin only after the final blend. Mixing solved positions
    // would shorten the bones as the joint directions diverge.
    pub fn mix(&self, other: &Self, t: f64) -> Self {
        if t <= 0. {
            return *self;
        }
        if t >= 1. {
            return *other;
        }
        Self {
            root: lerp(self.root, other.root, t),
            dirs: std::array::from_fn(|i| slerp(self.dirs[i], other.dirs[i], t)),
            contacts: std::array::from_fn(|i| self.contacts[i].mix(other.contacts[i], t)),
        }
    }

    pub fn solve(&self, lengths: &[f64; JOINT_COUNT]) -> Pose {
        let mut pose = [[0.; 3]; JOINT_COUNT];
        pose[0] = self.root;
        for i in 1..JOINT_COUNT {
            pose[i] = add(
                pose[PARENTS[i] as usize],
                scale(self.dirs[i - 1], lengths[i]),
            );
        }
        for (contact, hip) in self.contacts.iter().zip([13, 17]) {
            if contact.weight > 0. {
                let target = lerp(pose[hip + 2], contact.target, contact.weight);
                solve_limb(
                    &mut pose,
                    hip,
                    target,
                    lengths[hip + 1],
                    lengths[hip + 2],
                    None,
                );
            }
        }
        pose
    }
}

pub(crate) fn solve_limb(
    pose: &mut Pose,
    base: usize,
    target: Vec3,
    upper: f64,
    lower: f64,
    pole: Option<Vec3>,
) -> bool {
    let joint = base + 1;
    let tip = base + 2;
    let child = base + 3;
    let origin = pose[base];
    let before = pose[tip];
    let delta = sub(target, origin);
    let axis = normalized(delta)
        .or_else(|| normalized(sub(before, origin)))
        .unwrap_or([0., -1., 0.]);
    let reach = length(delta).clamp((upper - lower).abs() + 1e-6, upper + lower - 1e-6);
    let project = |v| sub(v, scale(axis, dot(v, axis)));
    let mut bend = project(pole.unwrap_or_else(|| sub(pose[joint], origin)));
    if length(bend) < 1e-5 {
        bend = project(if axis[2].abs() > 0.95 { X } else { Z });
    }
    let along = (upper * upper - lower * lower + reach * reach) / (2. * reach);
    let height = (upper * upper - along * along).max(0.).sqrt();
    pose[joint] = add(
        add(origin, scale(axis, along)),
        scale(bend, height / length(bend)),
    );
    pose[tip] = add(origin, scale(axis, reach));
    pose[child] = add(pose[child], sub(pose[tip], before));
    (length(delta) - reach).abs() < 1e-8
}
