use figure_motion::Pack;
use std::{env, error::Error, fs};

fn main() -> Result<(), Box<dyn Error>> {
    let mut args = env::args().skip(1);
    let usage = "usage: cargo run --example sample -- <pack> <clipId> <time>";
    let path = args.next().ok_or(usage)?;
    let id = args.next().ok_or(usage)?;
    let seconds: f64 = args.next().ok_or(usage)?.parse()?;
    if args.next().is_some() || !seconds.is_finite() {
        return Err(usage.into());
    }
    let pack = Pack::from_slice(&fs::read(path)?)?;
    let clip = pack
        .clip(&id)
        .ok_or_else(|| format!("unknown clip {id:?}"))?;
    println!("{}", serde_json::to_string(&clip.sample(seconds))?);
    Ok(())
}
