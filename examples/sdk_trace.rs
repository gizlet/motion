//! Numerical reference for the JS SDK. Each output line is a JSON array.
//! Run both implementations with `npm run test:parity` at the repository root.
use motion::{Actor, Library, MotionError};

fn step(actor: &mut Actor<'_>, delta: f64) {
    let pose = actor.tick(delta);
    println!(
        "[{:?},{:?},{},{:?}]",
        actor.time(),
        actor.distance(),
        actor.is_one_shot(),
        pose
    );
}

fn main() -> Result<(), MotionError> {
    let library = Library::builtin()?;
    for (prefix, clip) in library.clips() {
        for phase in [-0.27, 0., 0.03, 0.27, 0.5, 0.83, 1., 2.13] {
            let t = phase * clip.duration();
            println!(
                "[\"{}/{}\",{:?},{:?}]",
                prefix,
                clip.id(),
                t,
                clip.sample(t)
            );
        }
    }

    let mut actor = library.actor("base/walk")?;
    step(&mut actor, 0.11);
    actor.set_base("base/run", 0.15)?;
    step(&mut actor, 0.06);
    actor.play_once("fight/jab", 0.07)?;
    step(&mut actor, 0.03);
    actor.play_once("fight/kick", 0.065)?;
    step(&mut actor, 0.04);
    actor.set_base("base/walk", 0.1)?;
    step(&mut actor, 0.53);
    step(&mut actor, 0.1);
    step(&mut actor, -0.09);
    actor.play("base/P074", 0.2)?;
    step(&mut actor, 0.11);
    step(&mut actor, 3.0);
    Ok(())
}
