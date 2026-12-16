//! The selector is a short, visible arc of a circular library. Positions are
//! measured in items. Draw, touch and pointer picking use the same projection.
use crate::state::Gallery;
use gizlet_device_input::Button;
use motion::ffi::{self as rl, Vector2};

#[derive(Default)]
pub struct Scroll {
    pub offset: f32,
    velocity: f32,
    dragging: bool,
}

impl Scroll {
    pub fn retarget(&mut self, from: usize, to: usize, count: usize) {
        let n = count as f32;
        let delta = (to as f32 - from as f32 + n * 0.5).rem_euclid(n) - n * 0.5;
        // Keep every existing item in place when its logical index changes.
        self.offset += delta;
        if !self.dragging && self.velocity * self.offset > 0. {
            self.velocity = 0.;
        }
    }
    pub fn advance(&mut self, dt: f32) {
        if self.dragging {
            return;
        }
        // Closed-form critically damped response. Late frames don't overshoot.
        let omega = 23.;
        let slope = self.velocity + omega * self.offset;
        let decay = (-omega * dt).exp();
        self.offset = (self.offset + slope * dt) * decay;
        self.velocity = (self.velocity - slope * omega * dt) * decay;
        if self.offset.abs() < 0.0004 && self.velocity.abs() < 0.02 {
            self.offset = 0.;
            self.velocity = 0.;
        }
    }
}

#[derive(Clone, Copy)]
pub struct Layout {
    pub w: f32,
    pub h: f32,
    pub k: f32,
    pub count: usize,
}
#[derive(Clone, Copy, Debug)]
pub struct Place {
    pub x: f32,
    pub floor: f32,
    pub scale: f32,
    pub turn: f32,
    pub alpha: f32,
    pub strength: f32,
    pub width: f32,
    pub height: f32,
}
impl Layout {
    pub fn new(w: f32, h: f32) -> Self {
        let k = (w / 640.).min(h / 480.).clamp(0.5, 4.);
        let count = if w / h > 1.56 { 7 } else { 5 };
        Self { w, h, k, count }
    }
    pub fn pitch(self) -> f32 {
        self.place(1.).x - self.w * 0.5
    }
    pub fn place(self, offset: f32) -> Place {
        let far = (self.count / 2) as f32;
        let a = offset / far * 0.92;
        let z = (1. - a.cos()) / (1. - 0.92_f32.cos());
        let perspective = 1. / (1. + z * 0.19);
        // A small linear spacing term leaves room for longer pose names as
        // the outermost pair turns away on widescreen displays.
        let arc = a.sin() * perspective * 1.19 / 0.92_f32.sin();
        let x = self.w * (0.5 + 0.402 * (0.56 * arc + 0.44 * offset / far));
        let prominence = (1. - offset.abs()).clamp(0., 1.);
        let focus = prominence * prominence * (3. - 2. * prominence);
        let scale = perspective * (1. - 0.21 * z).max(0.56) * (0.9 + 0.225 * focus);
        let alpha = (far + 0.5 - offset.abs()).clamp(0., 0.5) / 0.5;
        Place {
            x,
            floor: self.h * (0.784 + 0.028 * focus - 0.048 * z),
            scale,
            turn: -a * 0.53,
            alpha,
            strength: focus,
            width: self.w / (self.count as f32) * 0.84 * scale,
            height: self.h * 0.165 * scale,
        }
    }
    pub fn position(self, index: usize, v: &Gallery) -> Option<Place> {
        let len = v.groups[v.group].len() as f32;
        let d =
            (index as f32 - v.index as f32 + v.scroll.offset + len / 2.).rem_euclid(len) - len / 2.;
        let slot = self.place(d);
        (slot.alpha > 0.001).then_some(slot)
    }
    pub fn tile(self, i: usize) -> rl::Rectangle {
        let k = self.k;
        rl::Rectangle {
            x: self.w * 0.5 + ((i % 3) as f32 - 1.5) * 111. * k + 3. * k,
            y: self.h * 0.5 + ((i / 3) as f32 - 1.5) * 56. * k + 3. * k,
            width: 105. * k,
            height: 50. * k,
        }
    }
    fn closest(self, v: &Gallery, x: f32) -> usize {
        (0..v.groups[v.group].len())
            .filter_map(|idx| self.position(idx, v).map(|s| (idx, (s.x - x).abs())))
            .min_by(|a, b| a.1.total_cmp(&b.1))
            .map_or(v.index, |s| s.0)
    }
}

#[derive(Default)]
enum Drag {
    #[default]
    None,
    Camera {
        moved: f32,
    },
    Row {
        first: f32,
        last: f32,
        moved: bool,
    },
}
#[derive(Default)]
pub struct Pointer {
    drag: Drag,
    wheel: f32,
}
impl Pointer {
    fn begin(&mut self, v: &mut Gallery, l: Layout, m: Vector2) {
        let x = m.x / l.k;
        self.drag = Drag::None;
        if v.picker.is_some() {
            let hit = (0..9).find(|&i| {
                let q = l.tile(i);
                m.x >= q.x && m.x <= q.x + q.width && m.y >= q.y && m.y <= q.y + q.height
            });
            if let Some(i) = hit {
                v.picker = Some(i);
                v.press(Button::A)
            } else {
                v.picker = None
            }
            return;
        }
        if m.y > l.h * 0.59 && m.y < l.h * 0.90 {
            self.drag = Drag::Row {
                first: m.x,
                last: m.x,
                moved: false,
            };
            v.scroll.dragging = true;
            v.scroll.velocity = 0.;
        } else if (m.y - 25. * l.k).abs() < 20. * l.k && (m.x - l.w * 0.5).abs() < 99. * l.k {
            let group = (((m.x - l.w * 0.5) / (66. * l.k)).round() + 1.) as usize;
            if group != v.group {
                v.select(group, 0);
            }
        } else if x < 160. && (m.y - l.h * 0.19).abs() < 19. * l.k {
            v.press(Button::Down)
        } else if m.x > l.w - 147. * l.k && m.y < 55. * l.k {
            v.press(Button::Select)
        } else if m.y < l.h * 0.90 {
            self.drag = Drag::Camera { moved: 0. }
        }
    }
    fn update(&mut self, v: &mut Gallery, l: Layout, x: f32, dx: f32) {
        match &mut self.drag {
            Drag::Camera { moved } => {
                *moved += dx.abs();
                v.angle = (v.angle - dx * 0.55 / l.k).rem_euclid(360.);
            }
            Drag::Row { first, last, moved } => {
                if !*moved && (x - *first).abs() < 4. * l.k {
                    return;
                }
                *moved = true;
                v.scroll.offset += ((x - *last) / l.pitch()).clamp(-6., 6.);
                *last = x;
                // Crossing the center changes the main pose even during a swipe.
                while v.scroll.offset.abs() > 0.5 {
                    v.press(if v.scroll.offset < 0. {
                        Button::Right
                    } else {
                        Button::Left
                    })
                }
            }
            Drag::None => {}
        }
    }
    fn end(&mut self, v: &mut Gallery, l: Layout, x: f32) {
        if let Drag::Row { moved: false, .. } = self.drag {
            let hit = l.closest(v, x);
            if hit != v.index {
                v.select(v.group, hit)
            }
        }
        if matches!(self.drag, Drag::Camera{moved} if moved<3.*l.k) {
            v.press(Button::A);
        }
        v.scroll.dragging = false;
        self.drag = Drag::None;
    }
    fn wheel(&mut self, v: &mut Gallery, scroll: Vector2) {
        if v.scroll.dragging {
            return;
        }
        let d = if scroll.x.abs() > scroll.y.abs() {
            scroll.x
        } else {
            scroll.y
        };
        if d * self.wheel < 0. {
            self.wheel = 0.
        }
        self.wheel = (self.wheel + d).clamp(-3., 3.);
        let steps = self.wheel.trunc() as i32;
        self.wheel -= steps as f32;
        for _ in 0..steps.abs() {
            v.press(if steps < 0 {
                Button::Right
            } else {
                Button::Left
            })
        }
    }
    pub fn read(&mut self, v: &mut Gallery, l: Layout) {
        unsafe {
            let m = rl::GetMousePosition();
            self.wheel(v, rl::GetMouseWheelMoveV());
            if rl::IsMouseButtonPressed(0) {
                self.begin(v, l, m)
            } else if rl::IsMouseButtonDown(0) {
                self.update(v, l, m.x, rl::GetMouseDelta().x)
            }
            if rl::IsMouseButtonReleased(0)
                || (!rl::IsMouseButtonDown(0) && !matches!(self.drag, Drag::None))
            {
                self.end(v, l, m.x)
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use motion::Library;
    #[test]
    fn perspective_and_hit_testing() {
        let lib = Library::builtin().unwrap();
        let v = Gallery::new(&lib);
        for (w, h) in [(640., 480.), (1024., 768.), (1280., 720.)] {
            let l = Layout::new(w, h);
            let c = l.place(0.);
            assert_eq!(c.x, w * 0.5);
            let mut prev = c;
            for i in 1..=l.count / 2 {
                let r = l.place(i as f32);
                let left = l.place(-(i as f32));
                assert!(r.x > prev.x && r.x < w && r.floor < prev.floor && r.scale < prev.scale);
                assert!((r.x + left.x - w).abs() < 0.001);
                assert_eq!(l.closest(&v, r.x), (v.index + i) % 7);
                prev = r;
            }
        }
    }
    #[test]
    fn wrap_keeps_the_pose_continuous_and_spring_settles() {
        let lib = Library::builtin().unwrap();
        let mut v = Gallery::new(&lib);
        v.select(0, 6);
        v.scroll = Scroll::default();
        let l = Layout::new(640., 480.);
        let start = l.position(0, &v).unwrap().x;
        v.press(Button::Right);
        assert_eq!(v.index, 0);
        assert_eq!(l.position(0, &v).unwrap().x, start);
        for _ in 0..28 {
            v.tick(1. / 60.)
        }
        assert!(v.scroll.offset.abs() < 0.002);
        v.press(Button::Left);
        assert_eq!(v.index, 6);
        assert!(v.scroll.offset < 0.);
    }
    #[test]
    fn click_wheel_and_held_directions_keep_selection_in_sync() {
        let lib = Library::builtin().unwrap();
        let mut v = Gallery::new(&lib);
        let l = Layout::new(640., 480.);
        let mut pointer = Pointer::default();
        let slot = l.place(-2.);
        pointer.begin(
            &mut v,
            l,
            Vector2 {
                x: slot.x,
                y: slot.floor,
            },
        );
        pointer.end(&mut v, l, slot.x);
        assert_eq!(v.index, 0);
        pointer.wheel(&mut v, Vector2 { x: 0., y: 1. });
        assert_eq!(v.index, 6);
        for _ in 0..4 {
            pointer.wheel(&mut v, Vector2 { x: -0.25, y: 0. })
        }
        assert_eq!(v.index, 0);
        let mut frame = gizlet_device_input::Frame::default();
        frame.mapped.buttons[Button::Right as usize] = true;
        for _ in 0..40 {
            v.input(&frame, 1. / 60.);
            v.tick(1. / 60.)
        }
        assert_eq!(v.index, 3);
        v.press(Button::Down);
        v.press(Button::Down);
        pointer.begin(&mut v, l, Vector2 { x: 590., y: 25. });
        assert!(v.picker.is_some());
        let q = l.tile(8);
        pointer.begin(
            &mut v,
            l,
            Vector2 {
                x: q.x + 4.,
                y: q.y + 4.,
            },
        );
        assert_eq!(v.skin, crate::state::Skin::Female);
    }
    #[test]
    fn swipe_stays_in_its_row() {
        let lib = Library::builtin().unwrap();
        let mut v = Gallery::new(&lib);
        let mut pointer = Pointer::default();
        let l = Layout::new(640., 480.);
        let start = v.angle;
        pointer.begin(&mut v, l, Vector2 { x: 320., y: 390. });
        pointer.update(&mut v, l, 320. - 2.1 * l.pitch(), -2.1 * l.pitch());
        assert_eq!(v.index, 4);
        pointer.end(&mut v, l, 20.);
        assert!(v.scroll.offset.abs() < 0.12);
        assert_ne!(v.angle, start);
        pointer.begin(&mut v, l, Vector2 { x: 320., y: 180. });
        pointer.update(&mut v, l, 210., -110.);
        pointer.end(&mut v, l, 210.);
        assert_eq!(v.index, 4);
    }
}
