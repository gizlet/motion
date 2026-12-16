//! JSON validation is kept entirely out of the playback path.
use super::{
    math::normalized,
    solve::{Contact, State},
    Clip, Key, Pack, Vec3, JOINT_COUNT, JOINT_NAMES, PARENTS,
};
use serde::Deserialize;
use std::collections::{BTreeMap, HashSet};

#[derive(Deserialize)]
pub(super) struct RawPack {
    version: u32,
    rig: Rig,
    clips: Vec<RawClip>,
}

#[derive(Deserialize)]
struct Rig {
    names: [String; JOINT_COUNT],
    parents: [i8; JOINT_COUNT],
    lengths: [f64; JOINT_COUNT],
}

#[derive(Deserialize)]
struct RawClip {
    id: String,
    name: String,
    #[serde(rename = "loop")]
    looping: bool,
    duration: f64,
    #[serde(default)]
    speed: f64,
    frames: Vec<RawKey>,
}

#[derive(Deserialize)]
struct RawKey {
    time: f64,
    root: Vec3,
    dirs: [Vec3; JOINT_COUNT - 1],
    #[serde(default)]
    pins: BTreeMap<Side, Vec3>,
}

#[derive(Deserialize, Eq, Ord, PartialEq, PartialOrd)]
enum Side {
    L,
    R,
}

fn valid(v: &Vec3) -> bool {
    v.iter().all(|component| component.abs() < 1e6)
}

impl TryFrom<RawPack> for Pack {
    type Error = String;

    fn try_from(raw: RawPack) -> Result<Self, String> {
        if raw.version != 1 {
            return Err(format!("unsupported Figure Motion version {}", raw.version));
        }
        if raw.rig.names != JOINT_NAMES || raw.rig.parents != PARENTS {
            return Err("joint names or parents differ from Figure Motion 1".into());
        }
        let lengths = raw.rig.lengths;
        if lengths[0] != 0. || !lengths[1..].iter().all(|k| k.is_finite() && *k >= 1e-5) {
            return Err("rig requires zero root length and bones of at least 0.00001 m".into());
        }
        if raw.clips.is_empty() {
            return Err("a pack requires at least one clip".into());
        }
        let mut ids = HashSet::new();
        for clip in &raw.clips {
            if clip.id.trim().is_empty() || !ids.insert(&clip.id) {
                return Err(format!("empty or duplicate clip id {:?}", clip.id));
            }
        }
        let clips = raw
            .clips
            .into_iter()
            .map(|clip| clip.validate(lengths))
            .collect::<Result<Vec<_>, _>>()?;
        Ok(Self { clips, lengths })
    }
}

impl RawClip {
    fn validate(self, lengths: [f64; JOINT_COUNT]) -> Result<Clip, String> {
        if self.duration <= 0. || !self.duration.is_finite() {
            return Err(format!("{}: duration must be finite and positive", self.id));
        }
        if self.frames.first().map(|key| key.time) != Some(0.) {
            return Err(format!("{}: a key at time zero is required", self.id));
        }
        let mut keys = Vec::with_capacity(self.frames.len());
        let mut last = -1.;
        for (i, key) in self.frames.into_iter().enumerate() {
            if !key.time.is_finite() || key.time <= last || key.time > self.duration {
                return Err(format!("{}: invalid time at key {i}", self.id));
            }
            last = key.time;
            if !valid(&key.root) || !key.pins.values().all(valid) {
                return Err(format!("{}: invalid root or pin at key {i}", self.id));
            }
            let mut dirs = key.dirs;
            for (j, v) in dirs.iter_mut().enumerate() {
                *v = normalized(*v).filter(|_| valid(v)).ok_or_else(|| {
                    format!(
                        "{}: invalid {} direction at key {i}",
                        self.id,
                        JOINT_NAMES[j + 1]
                    )
                })?;
            }
            let state = State {
                root: key.root,
                dirs,
                contacts: [
                    Contact::new(key.pins.get(&Side::L).copied()),
                    Contact::new(key.pins.get(&Side::R).copied()),
                ],
            };
            keys.push(Key {
                time: key.time,
                state,
            });
        }
        Ok(Clip {
            id: self.id,
            name: self.name,
            duration: self.duration,
            speed: self.speed,
            looping: self.looping,
            keys,
            lengths,
        })
    }
}
