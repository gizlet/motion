//! Navigation, time and settings are independent of the drawing context.
use crate::carousel::Scroll;
use gizlet_device_input::{Button, Frame, BUTTONS};
use motion::{Clip, Library, Player};
use serde::{Deserialize, Serialize};
use std::{env, fs, path::PathBuf};

#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Skin {
    #[default]
    Ink,
    Rig,
    Neon,
    Chalk,
    Mech,
    G1,
    Tesla,
    Male,
    Female,
}
impl Skin {
    pub const ALL: [Self; 9] = [
        Self::Ink,
        Self::Rig,
        Self::Neon,
        Self::Chalk,
        Self::Mech,
        Self::G1,
        Self::Tesla,
        Self::Male,
        Self::Female,
    ];
    pub fn next(self) -> Self {
        Self::ALL[(self.index() + 1) % Self::ALL.len()]
    }
    pub fn index(self) -> usize {
        Self::ALL.iter().position(|s| *s == self).unwrap()
    }
    pub fn label(self, zh: bool) -> &'static str {
        let names = if zh {
            [
                "水墨", "骨架", "霓虹", "极简", "机甲", "G1", "Tesla", "男骨", "女骨",
            ]
        } else {
            [
                "Ink", "Rig", "Neon", "Chalk", "Mech", "G1", "Tesla", "Male", "Female",
            ]
        };
        names[self.index()]
    }
}
pub const SPEEDS: [f64; 4] = [1., 0.5, 0.25, 2.];

#[derive(Serialize, Deserialize)]
pub struct Settings {
    pub key: String,
    pub skin: Skin,
    pub speed: usize,
    pub angle: f32,
}
fn file() -> Option<PathBuf> {
    env::var_os("GIZLET_SAVE_DIR")
        .filter(|x| !x.is_empty())
        .map(|dir| PathBuf::from(dir).join("gallery.json"))
}
impl Settings {
    pub fn load() -> Option<Settings> {
        serde_json::from_slice(&fs::read(file()?).ok()?).ok()
    }
    pub fn save(&self) -> std::io::Result<()> {
        if let Some(path) = file() {
            fs::create_dir_all(path.parent().unwrap())?;
            let tmp = path.with_extension("tmp");
            fs::write(&tmp, serde_json::to_vec(self)?)?;
            fs::rename(tmp, path)?;
        }
        Ok(())
    }
}
pub struct Entry<'a> {
    pub key: String,
    pub clip: &'a Clip,
    pub en: &'static str,
    pub zh: &'a str,
    pub preview: f64,
    pub yaw: f32,
    pub height: f32,
    pub radius: f32,
}

impl<'a> Entry<'a> {
    fn new(ns: &str, c: &'a Clip) -> Self {
        let key = format!("{ns}/{}", c.id());
        let (en, zh, preview) = match key.as_str() {
            "base/idle" => ("Idle", "待机", 0.35),
            "base/walk" => ("Walk", "行走", 0.48),
            "base/run" => ("Run", "奔跑", 0.42),
            "base/jump" => ("Jump", "跳跃", 0.49),
            "base/squat" => ("Squat", "下蹲", 0.5),
            "base/wave" => ("Wave", "招手", 0.38),
            "base/routine" => ("Balance", "平衡组合", 0.44),
            "fight/idle" => ("Ready", "格斗待机", 0.3),
            "fight/jab" => ("Jab", "直拳", 0.45),
            "fight/guard" => ("Guard", "格挡", 0.57),
            "fight/kick" => ("Side kick", "侧踢", 0.45),
            "fight/upper" => ("Uppercut", "上勾拳", 0.48),
            "fight/step" => ("Step", "移步", 0.38),
            "fight/cross" => ("Cross", "连拳", 0.48),
            "fight/sweep" => ("Sweep", "低扫", 0.48),
            "fight/burst" => ("Spin kick", "回旋踢", 0.58),
            "fight/hurt" => ("Recoil", "受击", 0.51),
            "fight/dodge" => ("Dodge", "闪避", 0.48),
            "fight/jump" => ("Leap", "腾跃", 0.48),
            "fight/ko" => ("Fall", "倒地", 0.67),
            "fight/victory" => ("Victory", "胜利", 0.77),
            "base/P001" => ("Hip pose", c.name(), 0.),
            "base/P003" => ("Look back", c.name(), 0.),
            "base/P026" => ("Kneel", c.name(), 0.),
            "base/P074" => ("Front split", c.name(), 0.),
            "base/P075" => ("Side split", c.name(), 0.),
            "base/P012" => ("Side raise", c.name(), 0.),
            "base/P008" => ("Split", c.name(), 0.),
            "base/P011" => ("Stretch", c.name(), 0.),
            "base/P038" => ("Backbend", c.name(), 0.),
            "base/P072" => ("Bridge", c.name(), 0.),
            _ => ("Motion", c.name(), 0.4),
        };
        // Fit the whole clip, not the changing size of one pose.
        let (mut radius, mut height) = (0.0f32, 0.0f32);
        for step in 0..=30 {
            let pose = c.sample(c.duration() * step as f64 / 30.);
            for (i, [x, y, z]) in pose.iter().enumerate() {
                radius = radius.max(x.hypot(*z) as f32);
                height = height.max(*y as f32 + if i == 4 { 0.12 } else { 0.018 });
            }
        }
        let yaw = match key.as_str() {
            "base/run" | "base/walk" | "base/squat" => -67.,
            "base/P074" => -68.,
            "base/P072" | "base/P075" => -8.,
            _ if ns == "fight" => -42.,
            _ => -20.,
        };
        Entry {
            clip: c,
            key,
            en,
            zh,
            preview,
            yaw,
            height,
            radius,
        }
    }
    pub fn still(&self) -> bool {
        self.clip.key_count() == 1
    }
}

// The lens follows the same smoothstep as the skeleton. Retargeting
// during a rapid sweep starts from the visible lens, not the last tab.
#[derive(Clone, Copy)]
pub struct Framing {
    pub height: f32,
    pub radius: f32,
    pub angle: f32,
    pub phase: f32,
}
impl Framing {
    fn mix(self, target: Self, t: f32) -> Self {
        let weight = t * t * (3. - 2. * t);
        let lerp = |x: f32, y: f32| x + (y - x) * weight;
        let arc = |x: f32, y: f32, period: f32| {
            x + ((y - x + period * 0.5).rem_euclid(period) - period * 0.5) * weight
        };
        Self {
            height: lerp(self.height, target.height),
            radius: lerp(self.radius, target.radius),
            angle: arc(self.angle, target.angle, 360.),
            phase: arc(self.phase, target.phase, 1.),
        }
    }
}

pub struct Gallery<'a> {
    pub groups: [Vec<Entry<'a>>; 3],
    pub group: usize,
    pub index: usize,
    pub time: f64,
    pub playing: bool,
    pub skin: Skin,
    pub angle: f32,
    pub speed: usize,
    pub picker: Option<usize>,
    pub scroll: Scroll,
    pub player: Player<'a>,
    lens: Option<(Framing, f64, f64)>,
    held: [bool; BUTTONS],
    repeat: [f64; 2],
}
impl<'a> Gallery<'a> {
    pub fn new(lib: &'a Library) -> Self {
        let mut groups: [Vec<_>; 3] = Default::default();
        for (ns, c) in lib.clips() {
            let g = if c.key_count() == 1 {
                2
            } else if ns == "fight" {
                1
            } else {
                0
            };
            groups[g].push(Entry::new(ns, c));
        }
        let mut v = Self {
            player: Player::new(groups[0][0].clip),
            lens: None,
            groups,
            group: 0,
            index: 0,
            time: 0.,
            playing: true,
            skin: Skin::Ink,
            angle: 0.,
            speed: 0,
            held: [false; BUTTONS],
            repeat: [0.; 2],
            picker: None,
            scroll: Scroll::default(),
        };
        v.find("base/run");
        v.settle();
        v
    }
    pub fn settings(&self) -> Settings {
        Settings {
            key: self.entry().key.clone(),
            skin: self.skin,
            angle: self.angle,
            speed: self.speed,
        }
    }
    pub fn restore(&mut self, p: Settings) {
        if self.find(&p.key) {
            self.settle();
            self.angle = p.angle.rem_euclid(360.);
            self.skin = p.skin;
            self.speed = p.speed.min(SPEEDS.len() - 1);
        }
    }
    pub fn entry(&self) -> &Entry<'a> {
        &self.groups[self.group][self.index]
    }
    pub fn find(&mut self, key: &str) -> bool {
        for (g, group) in self.groups.iter().enumerate() {
            if let Some(i) = group.iter().position(|e| e.key == key) {
                self.select(g, i);
                return true;
            }
        }
        false
    }
    pub fn settle(&mut self) {
        self.scroll = Scroll::default();
        self.player.seek(self.time);
        self.lens = None;
    }
    pub fn lens(&self) -> Framing {
        let e = self.entry();
        let target = Framing {
            height: e.height,
            radius: e.radius,
            angle: self.angle,
            phase: (self.time / e.clip.duration()) as f32,
        };
        match self.lens {
            Some((source, t, _)) => source.mix(target, t.min(1.) as f32),
            None => target,
        }
    }
    pub fn select(&mut self, g: usize, i: usize) {
        let previous = self.lens();
        if self.group == g {
            self.scroll.retarget(self.index, i, self.groups[g].len());
        } else {
            self.scroll = Scroll::default();
        }
        self.group = g;
        self.index = i;
        self.time = 0.;
        self.playing = !self.entry().still();
        self.angle = self.entry().yaw;
        let duration = self.fade_length();
        self.lens = Some((previous, 0., duration));
        self.player.play(self.entry().clip, duration);
    }
    fn fade_length(&self) -> f64 {
        (0.165 * if self.playing { SPEEDS[self.speed] } else { 1. })
            .min(self.entry().clip.duration() * 0.55)
    }
    pub fn seek(&mut self, time: f64) {
        self.time = time.clamp(0., self.entry().clip.duration());
        self.player.seek(self.time);
        self.lens = None;
        self.playing = false;
    }
    pub fn tick(&mut self, dt: f64) {
        if self.picker.is_some() {
            return;
        }
        self.scroll.advance(dt as f32);
        if self.playing || self.lens.is_some() {
            let step = if self.playing {
                dt * SPEEDS[self.speed]
            } else {
                dt
            };
            let before = self.time;
            self.player.advance(step);
            if self.playing {
                self.time = self.player.time();
                if !self.entry().clip.is_looping() && self.time >= self.entry().clip.duration() {
                    // Only the gallery loops one-shots. Preserve the original
                    // pack behaviour for games and keep the fraction past the cut.
                    self.time = (before + step).rem_euclid(self.entry().clip.duration());
                    self.player.seek(self.time);
                    self.lens = None;
                }
            }
            if let Some((_, t, duration)) = &mut self.lens {
                *t += step / *duration;
                if *t >= 1. {
                    self.lens = None;
                }
            }
        }
    }
    pub fn press(&mut self, b: Button) {
        use Button::*;
        if let Some(index) = self.picker {
            match b {
                Up => self.picker = Some((index + 6) % 9),
                Down => self.picker = Some((index + 3) % 9),
                Left => self.picker = Some((index + 8) % 9),
                Right | X => self.picker = Some((index + 1) % 9),
                A => {
                    self.skin = Skin::ALL[index];
                    self.picker = None;
                }
                B | Select => self.picker = None,
                _ => {}
            }
            return;
        }
        match b {
            Select => self.picker = Some(self.skin.index()),
            Left | Right => {
                let n = self.groups[self.group].len();
                self.select(
                    self.group,
                    (self.index + if b == Left { n - 1 } else { 1 }) % n,
                );
            }
            Up | Down => self.select((self.group + if b == Up { 2 } else { 1 }) % 3, 0),
            A if self.entry().still() => self.press(Right),
            A => {
                if self.time >= self.entry().clip.duration() {
                    self.time = 0.
                }
                self.player.seek(self.time);
                self.lens = None;
                self.playing = !self.playing;
            }
            X => self.skin = self.skin.next(),
            Y => self.speed = (self.speed + 1) % SPEEDS.len(),
            L2 | R2 if !self.entry().still() => {
                self.seek(self.time + if b == L2 { -1. / 60. } else { 1. / 60. })
            }
            _ => {}
        }
    }
    pub fn input(&mut self, frame: &Frame, dt: f64) -> bool {
        let (x, y) = frame.mapped.sticks[0];
        for b in Button::ALL {
            let pressed = frame.active(b)
                || match b {
                    Button::Left => x < -0.6,
                    Button::Right => x > 0.6,
                    Button::Up => y < -0.6,
                    Button::Down => y > 0.6,
                    _ => false,
                };
            let first = pressed && !self.held[b as usize];
            self.held[b as usize] = pressed;
            match b {
                Button::B if first && self.picker.is_none() => return false,
                _ if self.picker.is_some() => {
                    if first {
                        self.press(b)
                    }
                }
                Button::Left | Button::Right => {
                    let idx = usize::from(b == Button::Right);
                    if first {
                        self.press(b);
                        self.repeat[idx] = 0.38
                    } else if pressed {
                        self.repeat[idx] -= dt;
                        if self.repeat[idx] <= 0. {
                            self.press(b);
                            self.repeat[idx] += 0.16;
                        }
                    }
                }
                Button::L1 | Button::R1 if pressed => {
                    self.angle += (if b == Button::L1 { -1. } else { 1. })
                        * if first { 4. } else { dt as f32 * 110. }
                }
                _ if first => self.press(b),
                _ => {}
            }
        }
        if self.picker.is_none() {
            self.angle =
                (self.angle + frame.mapped.sticks[1].0 * dt as f32 * 160.).rem_euclid(360.);
        }
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rapid_switches_keep_the_visible_pose_and_settle_on_stills() {
        let lib = Library::builtin().unwrap();
        let mut v = Gallery::new(&lib);
        v.tick(0.2);
        for key in ["base/P072", "base/P075", "fight/kick", "base/P008"] {
            let old = v.player.sample();
            let lens = v.lens();
            assert!(v.find(key));
            assert_eq!(v.player.sample(), old);
            assert!((v.lens().height - lens.height).abs() < 1e-5);
            v.tick(0.046);
        }
        v.tick(0.25);
        assert_eq!(v.time, 0.);
        assert_eq!(v.player.sample(), v.entry().clip.sample(0.));
        assert!(v.lens.is_none());
    }
    #[test]
    fn all_skins_retain_pose_camera_and_speed() {
        let lib = Library::builtin().unwrap();
        let mut v = Gallery::new(&lib);
        v.tick(0.36);
        let pose = v.player.sample();
        let mut seen = std::collections::BTreeSet::new();
        for _ in 0..9 {
            seen.insert(v.skin.index());
            v.press(Button::X);
            assert_eq!(v.player.sample(), pose);
        }
        assert_eq!(seen.len(), 9);
        assert_eq!(v.skin, Skin::Ink);
        v.press(Button::Select);
        v.press(Button::Up);
        v.press(Button::Left);
        v.tick(0.5);
        assert_eq!(v.player.sample(), pose);
        v.press(Button::A);
        assert_eq!(v.skin, Skin::G1);
        v.press(Button::Select);
        v.press(Button::Right);
        v.press(Button::B);
        assert_eq!(v.skin, Skin::G1);
        assert!(v.picker.is_none());
    }
    #[test]
    fn gallery_reaches_each_clip() {
        let lib = Library::builtin().unwrap();
        let mut v = Gallery::new(&lib);
        assert_eq!(v.groups.each_ref().map(Vec::len), [7, 14, 10]);
        assert_eq!(v.entry().key, "base/run");
        let mut ids = std::collections::BTreeSet::new();
        for _ in 0..3 {
            for _ in 0..v.groups[v.group].len() {
                ids.insert(v.entry().key.clone());
                v.press(Button::Right)
            }
            v.press(Button::Down);
        }
        assert_eq!(ids.len(), 31);
    }
    #[test]
    fn clicks_hold_pause_end_restore_and_exit() {
        let lib = Library::builtin().unwrap();
        let mut v = Gallery::new(&lib);
        let mut frame = Frame::default();
        frame.mapped.buttons[Button::X as usize] = true;
        for _ in 0..6 {
            assert!(v.input(&frame, 0.01))
        }
        assert_eq!(v.skin, Skin::Rig);
        v.press(Button::Y);
        v.tick(0.2);
        assert!((v.time - 0.1).abs() < 1e-5);
        v.press(Button::R2);
        assert!(!v.playing);
        assert!(v.find("fight/kick"));
        v.tick(10.);
        assert!(v.playing);
        assert!((v.time - 5.0_f64.rem_euclid(v.entry().clip.duration())).abs() < 1e-7);
        v.press(Button::A);
        let held = v.time;
        v.tick(1.);
        assert_eq!(v.time, held);
        v.press(Button::A);
        assert!(v.playing);
        v.find("base/P072");
        assert!(!v.playing);
        let settings = v.settings();
        v.press(Button::A);
        assert_ne!(v.entry().key, "base/P072");
        v.restore(settings);
        assert_eq!(v.entry().key, "base/P072");
        frame.presses[Button::B as usize] = true;
        assert!(!v.input(&frame, 0.01))
    }
}
