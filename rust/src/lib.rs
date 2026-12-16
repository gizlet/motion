#![doc = include_str!("../README.md")]
#![forbid(unsafe_code)]

/// Number of joints in a figure.
pub const JOINT_COUNT: usize = 21;

/// Joint order in a sampled pose. Left and right refer to the character.
pub const JOINT_NAMES: [&str; JOINT_COUNT] = [
    "pelvis",
    "spine",
    "chest",
    "neck",
    "head",
    "shoulderL",
    "elbowL",
    "wristL",
    "handL",
    "shoulderR",
    "elbowR",
    "wristR",
    "handR",
    "hipL",
    "kneeL",
    "ankleL",
    "toeL",
    "hipR",
    "kneeR",
    "ankleR",
    "toeR",
];

/// Coordinates in meters. Up is +Y and the character faces +Z.
pub type Vec3 = [f64; 3];

/// World-space joint positions in the order given by [`JOINT_NAMES`].
pub type Pose = [Vec3; JOINT_COUNT];

mod load;
mod math;
mod solve;

use solve::State;

/// Parent joint indices. The pelvis has no parent.
pub const PARENTS: [i8; JOINT_COUNT] = [
    -1, 0, 1, 2, 3, 2, 5, 6, 7, 2, 9, 10, 11, 0, 13, 14, 15, 0, 17, 18, 19,
];

/// A validated Figure Motion 1 pack. Loading owns the data, so the JSON buffer
/// may be released as soon as this succeeds.
#[derive(serde::Deserialize)]
#[serde(try_from = "load::RawPack")]
pub struct Pack {
    clips: Vec<Clip>,
    lengths: [f64; JOINT_COUNT],
}

/// Two-segment chains controlled by the game at runtime.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Limb {
    LeftArm,
    RightArm,
    LeftLeg,
    RightLeg,
}

impl Pack {
    /// Fit a sampled arm or leg to an actor-space wrist or ankle target.
    /// The optional pole is a bend direction relative to the shoulder or hip.
    /// Unreachable targets are clamped, returning false. Nonfinite input is ignored.
    pub fn reach(&self, pose: &mut Pose, limb: Limb, target: Vec3, pole: Option<Vec3>) -> bool {
        if target
            .iter()
            .chain(pole.iter().flatten())
            .any(|v| !v.is_finite() || v.abs() >= 1e6)
        {
            return false;
        }
        let i = match limb {
            Limb::LeftArm => 5,
            Limb::RightArm => 9,
            Limb::LeftLeg => 13,
            Limb::RightLeg => 17,
        };
        solve::solve_limb(
            pose,
            i,
            target,
            self.lengths[i + 1],
            self.lengths[i + 2],
            pole,
        )
    }

    /// Read a UTF-8 JSON pack and validate its rig, identifiers and keyframes.
    pub fn from_slice(bytes: &[u8]) -> serde_json::Result<Self> {
        serde_json::from_slice(bytes)
    }

    /// All clips in pack order.
    pub fn clips(&self) -> &[Clip] {
        &self.clips
    }

    /// Resolve an identifier once, then reuse the borrowed clip each tick.
    pub fn clip(&self, id: &str) -> Option<&Clip> {
        self.clips.iter().find(|clip| clip.id == id)
    }

    /// Bone lengths in metres, including a zero for the root.
    pub fn lengths(&self) -> &[f64; JOINT_COUNT] {
        &self.lengths
    }
}

struct Key {
    time: f64,
    state: State,
}

/// A reusable track. Sampling and blending only use fixed-size values.
pub struct Clip {
    id: String,
    name: String,
    looping: bool,
    duration: f64,
    speed: f64,
    keys: Vec<Key>,
    lengths: [f64; JOINT_COUNT],
}

impl Clip {
    /// Stable identifier in the pack.
    pub fn id(&self) -> &str {
        &self.id
    }

    /// Human-readable name from the pack.
    pub fn name(&self) -> &str {
        &self.name
    }

    /// Whether time wraps at the duration.
    pub fn is_looping(&self) -> bool {
        self.looping
    }

    /// Playback length in seconds.
    pub fn duration(&self) -> f64 {
        self.duration
    }

    /// Signed travel in metres per second for an in-place animation.
    pub fn speed(&self) -> f64 {
        self.speed
    }

    /// Number of authored keys.
    pub fn key_count(&self) -> usize {
        self.keys.len()
    }

    /// Wrap or clamp a time in seconds. Non-finite times restart at zero.
    pub fn local_time(&self, seconds: f64) -> f64 {
        if !seconds.is_finite() {
            0.
        } else if self.looping {
            seconds.rem_euclid(self.duration)
        } else {
            seconds.clamp(0., self.duration)
        }
    }

    fn state(&self, seconds: f64) -> State {
        let time = self.local_time(seconds);
        let next = self.keys.partition_point(|key| key.time <= time);
        // Loading checks that a zero-time key always exists.
        let a = &self.keys[next - 1];
        if next == self.keys.len() || a.time == time {
            return a.state;
        }
        let b = &self.keys[next];
        a.state.mix(&b.state, (time - a.time) / (b.time - a.time))
    }

    /// Evaluate a pose in metres, including both ankle constraints.
    pub fn sample(&self, seconds: f64) -> Pose {
        self.state(seconds).solve(&self.lengths)
    }

    /// Blend two independent clocks and solve the shared rig once.
    /// The output uses this clip's lengths. Weight is clamped to [0, 1].
    pub fn blend(&self, seconds: f64, other: &Clip, other_seconds: f64, weight: f64) -> Pose {
        if weight.is_nan() || weight <= 0. {
            return self.sample(seconds);
        }
        let b = other.state(other_seconds);
        if weight >= 1. {
            return b.solve(&self.lengths);
        }
        self.state(seconds).mix(&b, weight).solve(&self.lengths)
    }
}

#[derive(Clone)]
struct Transition {
    source: State,
    duration: f64,
    elapsed: f64,
}

/// An actor's playback clock with optional eased transitions and signed travel.
/// All state is inline and sampled poses are returned by value.
#[derive(Clone)]
pub struct Player<'a> {
    clip: &'a Clip,
    time: f64,
    distance: f64,
    fade: Option<Transition>,
}

impl<'a> Player<'a> {
    /// Start at the first key with zero travel.
    pub fn new(clip: &'a Clip) -> Self {
        Self {
            clip,
            time: 0.,
            distance: 0.,
            fade: None,
        }
    }

    /// Currently playing clip, or the target of an active transition.
    pub fn clip(&self) -> &'a Clip {
        self.clip
    }

    /// Current local playback time in seconds.
    pub fn time(&self) -> f64 {
        self.time
    }

    /// Signed travel in metres. Apply it to the actor's world transform.
    pub fn distance(&self) -> f64 {
        self.distance
    }

    /// Start another clip at time zero. Positive durations ease from the
    /// current unsolved state, even when a previous fade is interrupted.
    pub fn play(&mut self, clip: &'a Clip, fade_seconds: f64) {
        self.fade = (fade_seconds > 0. && fade_seconds.is_finite()).then(|| Transition {
            source: self.state(),
            duration: fade_seconds,
            elapsed: 0.,
        });
        self.clip = clip;
        self.time = 0.;
    }

    /// Seek without accumulating travel. Ends any active transition.
    pub fn seek(&mut self, seconds: f64) {
        self.time = self.clip.local_time(seconds);
        self.fade = None;
    }

    /// Advance without evaluating a pose. Negative steps play in reverse.
    pub fn advance(&mut self, dt: f64) {
        if !dt.is_finite() {
            return;
        }
        let next = self.clip.local_time(self.time + dt);
        let step = if self.clip.looping {
            dt
        } else {
            next - self.time
        };
        self.time = next;
        self.distance += self.clip.speed * step;
        if let Some(fade) = &mut self.fade {
            fade.elapsed += dt.abs();
            if fade.elapsed >= fade.duration {
                self.fade = None;
            }
        }
    }

    fn state(&self) -> State {
        let target = self.clip.state(self.time);
        if let Some(fade) = &self.fade {
            let t = fade.elapsed / fade.duration;
            fade.source.mix(&target, t * t * (3. - 2. * t))
        } else {
            target
        }
    }

    /// Evaluate the current pose without advancing the clock.
    pub fn sample(&self) -> Pose {
        self.state().solve(&self.clip.lengths)
    }

    /// Advance the clock and evaluate the pose for this tick.
    pub fn tick(&mut self, dt: f64) -> Pose {
        self.advance(dt);
        self.sample()
    }
}
