//! Isolated integration-test binary. The allocator only measures this test
//! thread while stepping animation, leaving the test runner out of the count.
use figure_motion::{Pack, Player};
use std::alloc::{GlobalAlloc, Layout, System};
use std::cell::Cell;
use std::hint::black_box;

thread_local! {
    static COUNT: Cell<Option<usize>> = const { Cell::new(None) };
}

struct Measured;

#[global_allocator]
static ALLOCATOR: Measured = Measured;

// SAFETY: every request, including its exact layout and pointer, is delegated
// to the same global system allocator. The counter is allocation-free TLS.
unsafe impl GlobalAlloc for Measured {
    unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
        COUNT.with(|counter| {
            if let Some(n) = counter.get() {
                counter.set(Some(n + 1))
            }
        });
        unsafe { System.alloc(layout) }
    }

    unsafe fn dealloc(&self, p: *mut u8, layout: Layout) {
        unsafe { System.dealloc(p, layout) }
    }
}

#[test]
fn fixed_size_playback_never_allocates() {
    let pack = Pack::from_slice(include_bytes!("../examples/two-clips.json")).unwrap();
    let a = &pack.clips()[0];
    let b = &pack.clips()[1];
    COUNT.with(|c| c.set(Some(0)));
    let mut player = Player::new(a);
    for i in 0..120 {
        let t = i as f64 / 60.;
        if i % 12 == 0 {
            player.play(if i % 24 == 0 { b } else { a }, 0.32);
        }
        black_box(player.tick(1. / 60.));
        black_box(b.sample(t));
        black_box(b.blend(t, a, 0., 0.3));
    }
    let count = COUNT.with(|c| c.replace(None));
    assert_eq!(count, Some(0));
}
