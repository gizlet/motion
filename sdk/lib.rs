//! Motion provides named clips and per-actor playback on top of Figure Motion.
//! A library owns all clips. Each actor borrows them, with its own clock and state.
//! Loading the library and stepping an actor require no window or graphics context.

#[cfg(not(feature = "raylib"))]
pub use figure_motion::*;
#[cfg(feature = "raylib")]
pub use figure_motion_raylib::*;
use std::{collections::BTreeMap, error::Error, fmt};

#[derive(Debug)]
pub struct MotionError(String);
impl fmt::Display for MotionError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}
impl Error for MotionError {}

/// Load packs during setup, then create actors. All packs share one rig.
#[derive(Default)]
pub struct Library {
    packs: BTreeMap<String, Pack>,
}

impl Library {
    /// Load the starter poses and the Arc Duel moves once at startup.
    ///
    /// ```
    /// let lib = motion::Library::builtin()?;
    /// let mut hero = lib.actor("fight/idle")?;
    /// hero.play_once("fight/kick", 0.06)?;
    /// let pose = hero.tick(1.0 / 60.0);
    /// assert_eq!(pose.len(), 21);
    /// # Ok::<(),motion::MotionError>(())
    /// ```
    #[cfg(feature = "builtin")]
    pub fn builtin() -> Result<Self, MotionError> {
        let mut lib = Self::default();
        lib.add_pack(
            "base",
            Pack::from_slice(include_bytes!("../data/motions.json"))
                .map_err(|e| MotionError(e.to_string()))?,
        )?;
        lib.add_pack(
            "fight",
            Pack::from_slice(include_bytes!("../data/fight.json"))
                .map_err(|e| MotionError(e.to_string()))?,
        )?;
        Ok(lib)
    }

    /// Register one pack under a unique prefix without a slash.
    pub fn add_pack(&mut self, prefix: &str, pack: Pack) -> Result<(), MotionError> {
        if prefix.trim().is_empty() || prefix.contains('/') || self.packs.contains_key(prefix) {
            return Err(MotionError(format!(
                "Invalid or duplicate pack name {prefix:?}"
            )));
        }
        if self.packs.values().any(|p| p.lengths() != pack.lengths()) {
            return Err(MotionError(format!("Bone lengths differ for {prefix}")));
        }
        self.packs.insert(prefix.to_owned(), pack);
        Ok(())
    }
    pub fn pack(&self, prefix: &str) -> Option<&Pack> {
        self.packs.get(prefix)
    }
    pub fn clip(&self, key: &str) -> Result<&Clip, MotionError> {
        key.split_once('/')
            .and_then(|(ns, id)| self.pack(ns)?.clip(id))
            .ok_or_else(|| MotionError(format!("Unknown motion {key:?}. Use pack/clip.")))
    }
    /// Iterate without creating names or allocating per clip.
    pub fn clips(&self) -> impl Iterator<Item = (&str, &Clip)> {
        self.packs
            .iter()
            .flat_map(|(name, p)| p.clips().iter().map(move |c| (name.as_str(), c)))
    }
    pub fn actor(&self, key: &str) -> Result<Actor<'_>, MotionError> {
        let base = self.clip(key)?;
        Ok(Actor {
            lib: self,
            player: Player::new(base),
            base,
            one_shot: None,
        })
    }
}

/// The host game owns world movement, hit detection and gameplay rules.
#[derive(Clone)]
pub struct Actor<'a> {
    lib: &'a Library,
    player: Player<'a>,
    base: &'a Clip,
    one_shot: Option<f64>,
}
impl<'a> Actor<'a> {
    /// Restart this action and keep it as the new base. Static poses hold.
    pub fn play(&mut self, key: &str, fade: f64) -> Result<(), MotionError> {
        let next = self.lib.clip(key)?;
        self.player.play(next, fade);
        self.base = next;
        self.one_shot = None;
        Ok(())
    }
    /// Safe to call each tick. Does not restart an unchanged action.
    /// During a one-shot this only changes the action to which it returns.
    pub fn set_base(&mut self, key: &str, fade: f64) -> Result<(), MotionError> {
        let next = self.lib.clip(key)?;
        if !std::ptr::eq(self.base, next) {
            self.base = next;
            if !self.is_one_shot() {
                self.player.play(next, fade);
            }
        }
        Ok(())
    }
    /// Trigger on a button press. Return to the current base at the end.
    /// A new trigger replaces any unfinished one-shot.
    pub fn play_once(&mut self, key: &str, fade: f64) -> Result<(), MotionError> {
        let next = self.lib.clip(key)?;
        if next.is_looping() {
            return Err(MotionError(format!("Use set_base for looping clip {key}")));
        }
        let fade = if fade.is_finite() {
            fade.clamp(0., next.duration())
        } else {
            0.
        };
        self.player.play(next, fade);
        self.one_shot = Some(fade);
        Ok(())
    }
    pub fn is_one_shot(&self) -> bool {
        self.one_shot.is_some()
    }
    pub fn clip(&self) -> &'a Clip {
        self.player.clip()
    }
    pub fn time(&self) -> f64 {
        self.player.time()
    }
    pub fn distance(&self) -> f64 {
        self.player.distance()
    }
    pub fn sample(&self) -> Pose {
        self.player.sample()
    }
    /// Advance by seconds. Keep excess time when a tick crosses the end.
    pub fn tick(&mut self, dt: f64) -> Pose {
        if !dt.is_finite() {
            return self.sample();
        }
        if let Some(fade) = self.one_shot {
            let left = self.clip().duration() - self.time();
            if dt >= left {
                self.player.advance(left);
                self.player.play(self.base, fade);
                self.one_shot = None;
                return self.player.tick(dt - left);
            }
        }
        self.player.tick(dt)
    }
}

#[cfg(all(test, feature = "builtin"))]
mod tests {
    use super::*;
    #[test]
    fn packs_and_duplicate_names() {
        let lib = Library::builtin().unwrap();
        assert_eq!(lib.clips().count(), 31);
        assert_ne!(
            lib.clip("base/jump").unwrap().duration(),
            lib.clip("fight/jump").unwrap().duration()
        );
        assert!(lib.clip("run").is_err());
        for (_, c) in lib.clips() {
            assert!(c.sample(0.).iter().flatten().all(|x| x.is_finite()))
        }
    }
    #[test]
    fn transition_changes_while_busy_and_preserves_extra_time() {
        let lib = Library::builtin().unwrap();
        let mut actor = lib.actor("fight/idle").unwrap();
        actor.play_once("fight/jab", 0.05).unwrap();
        actor.tick(0.1);
        actor.set_base("base/run", 0.08).unwrap();
        assert_eq!(actor.clip().id(), "jab");
        actor.tick(0.25);
        assert_eq!(actor.clip().id(), "run");
        assert!((actor.time() - 0.04).abs() < 1e-9);
        actor.set_base("base/run", 0.08).unwrap();
        actor.tick(0.12);
        assert!((actor.time() - 0.16).abs() < 1e-9);
        assert!(!actor.is_one_shot());
    }
    #[test]
    fn holding_and_interrupting() {
        let lib = Library::builtin().unwrap();
        let mut a = lib.actor("base/P075").unwrap();
        let mut b = lib.actor("fight/idle").unwrap();
        let rest = a.sample();
        assert_eq!(a.tick(5.), rest);
        b.play_once("fight/kick", 0.06).unwrap();
        b.tick(0.2);
        let before = b.sample();
        assert!(b.play_once("base/run", 0.1).is_err());
        assert!(b.play("fight/missing", 0.05).is_err());
        assert_eq!(b.sample(), before);
        b.play("fight/ko", 0.08).unwrap();
        assert!(!b.is_one_shot());
        assert_eq!(b.tick(8.), lib.clip("fight/ko").unwrap().sample(1.));
        assert_eq!(a.sample(), rest);
    }
}
