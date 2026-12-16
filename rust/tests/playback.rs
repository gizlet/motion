use figure_motion::{Pack, Player, Pose, Vec3, PARENTS};
use serde_json::{json, Value};

const EXAMPLE: &[u8] = include_bytes!("../examples/two-clips.json");

fn load(edit: impl FnOnce(&mut Value)) -> serde_json::Result<Pack> {
    let mut data: Value = serde_json::from_slice(EXAMPLE)?;
    edit(&mut data);
    Pack::from_slice(&serde_json::to_vec(&data)?)
}

fn close(a: f64, b: f64) {
    assert!((a - b).abs() < 1e-10, "expected {b}, got {a}");
}

fn near(a: Vec3, b: Vec3) {
    for i in 0..3 {
        close(a[i], b[i]);
    }
}

fn offset(a: Vec3, b: Vec3) -> Vec3 {
    std::array::from_fn(|i| a[i] - b[i])
}

fn check_rig(pack: &Pack, pose: Pose) {
    for i in 1..pose.len() {
        let v = offset(pose[i], pose[PARENTS[i] as usize]);
        close(
            v.into_iter().map(|x| x * x).sum::<f64>().sqrt(),
            pack.lengths()[i],
        );
    }
}

#[test]
fn clamp_wrap_and_hold() {
    let pack = load(|p| {
        p["clips"][1]["duration"] = json!(3);
        p["clips"][1]["frames"][2]["root"] = json!([0, 0.89, 0]);
    })
    .unwrap();
    let clip = pack.clip("wave").unwrap();
    assert_eq!(clip.name(), "Raise left hand");
    assert_eq!(clip.key_count(), 3);
    assert_eq!(clip.sample(-0.25), clip.sample(2.));
    assert_eq!(clip.sample(3.), clip.sample(0.));
    assert_eq!(clip.sample(-8.), clip.sample(1.));
    assert_eq!(clip.sample(f64::NAN), clip.sample(0.));
    let rest = pack.clip("rest").unwrap();
    close(rest.local_time(-2.), 0.);
    close(rest.local_time(50.), 1.);
    assert_eq!(rest.sample(-2.), rest.sample(50.));
    assert!(pack.clip("absent").is_none());
}

#[test]
fn every_sample_and_blend_retains_bone_lengths_and_planted_ankles() {
    let pack = Pack::from_slice(EXAMPLE).unwrap();
    let a = pack.clip("rest").unwrap();
    let b = pack.clip("wave").unwrap();
    for frame in -64..150 {
        let time = frame as f64 / 60.;
        for pose in [b.sample(time), a.blend(0., b, time, 0.6)] {
            check_rig(&pack, pose);
            near(pose[15], [0.095, 0.045, 0.]);
            near(pose[19], [-0.095, 0.045, 0.]);
            near(offset(pose[16], pose[15]), [0., 0., 0.162]);
        }
    }
    assert_eq!(a.blend(0., b, 1., -1.), a.sample(0.));
    assert_eq!(a.blend(0., b, 1., 2.), b.sample(1.));
}

#[test]
fn opposite_bones_follow_the_specified_arc() {
    let pack = load(|p| {
        let keys = &mut p["clips"][1]["frames"];
        keys[0]["dirs"][0] = json!([2, 0, 0]);
        keys[1]["dirs"][0] = json!([-1, 0.001, 0]);
    })
    .unwrap();
    let clip = pack.clip("wave").unwrap();
    let mid = clip.sample(0.5);
    near(mid[0], [0.0175, 0.8875, 0.]);
    near(offset(mid[1], mid[0]), [0., 0., 0.2]); // X cross Y
    near(offset(mid[7], mid[6]), [0., 0., 0.258]); // -Y cross X
    assert!(clip.sample(1.)[1][0] < -0.16);
    for i in 0..101 {
        check_rig(&pack, clip.sample(i as f64 / 100.));
    }
}

#[test]
fn degenerate_axis_and_overreach_are_bounded() {
    let pack = load(|p| {
        let frame = &mut p["clips"][0]["frames"][0];
        frame["pins"] = json!({"L":[0.095,0.9,0],"R":[-0.095,0.9,10.]});
        for i in [13, 14] {
            frame["dirs"][i] = json!([0, -1, 0]);
        }
        for i in [17, 18] {
            frame["dirs"][i] = json!([0, 0, 1]);
        }
    })
    .unwrap();
    let pose = pack.clip("rest").unwrap().sample(0.);
    near(offset(pose[15], pose[13]), [0., -0.018001, 0.]);
    near(offset(pose[19], pose[17]), [0., 0., 0.865999]);
    assert!(pose[14][2] > 0.);
    assert!(pose[18][0] > pose[17][0]);
    check_rig(&pack, pose);
}

#[test]
fn weighted_pins_survive_cross_fading() {
    let pack = load(|p| {
        let mut base = p["clips"][1]["frames"][0].clone();
        base["pins"] = json!({});
        let mut left = base.clone();
        left["time"] = json!(1.);
        left["pins"] = json!({"L":[0.1,0.2,0.1]});
        p["clips"][0]["frames"] = json!([base, left]);
        left["pins"] = json!({"L":[0.2,0.1,0.]});
        p["clips"][1]["frames"] = json!([base, left]);
    })
    .unwrap();
    let a = &pack.clips()[0];
    let b = &pack.clips()[1];
    let raw = a.sample(0.)[15];
    let pose = a.blend(0.25, b, 0.75, 0.5);
    let expected = std::array::from_fn(|i| {
        0.5 * raw[i] + 0.125 * [0.1, 0.2, 0.1][i] + 0.375 * [0.2, 0.1, 0.][i]
    });
    near(pose[15], expected);
    check_rig(&pack, pose);
}

#[test]
fn player_preserves_pose_during_interrupted_fades_and_counts_travel() {
    let pack = load(|p| {
        p["clips"][0]["speed"] = json!(1.5);
        p["clips"][1]["speed"] = json!(-1.);
    })
    .unwrap();
    let a = &pack.clips()[0];
    let b = &pack.clips()[1];
    let mut player = Player::new(a);
    player.advance(4.);
    close(player.distance(), 1.5);
    player.play(b, 1.);
    let before = player.tick(0.5);
    assert_eq!(before, a.blend(0., b, 0.5, 0.5));
    player.play(a, 0.1);
    assert_eq!(before, player.sample());
    assert_eq!(player.tick(0.1), a.sample(0.1));
    player.play(b, 0.);
    player.tick(-6.25);
    close(player.time(), 1.75);
    close(player.distance(), 7.4);
    check_rig(&pack, player.sample());
}

#[test]
fn malformed_packs_are_rejected_before_playback() {
    for (path, bad) in [
        ("/version", json!(2)),
        ("/rig/parents/7", json!(20)),
        ("/rig/names/5", json!("other")),
        ("/rig/lengths/2", json!(0)),
        ("/clips", json!([])),
        ("/clips/0/id", json!(" ")),
        ("/clips/1/id", json!("rest")),
        ("/clips/1/duration", json!(0)),
        ("/clips/0/frames", json!([])),
        ("/clips/0/frames/0/time", json!(-1)),
        ("/clips/1/frames/1/time", json!(0)),
        ("/clips/1/frames/2/time", json!(3)),
        ("/clips/1/frames/0/root", json!([1, 2])),
        ("/clips/1/frames/0/dirs/2", json!([0, 0, 0])),
        ("/clips/1/frames/0/pins", json!({"X":[0,1,0]})),
        ("/clips/1/frames/0/pins/L", json!(null)),
    ] {
        assert!(
            load(|p| *p.pointer_mut(path).unwrap() = bad).is_err(),
            "accepted {path}"
        );
    }
    assert!(load(|p| p["source"] = json!({"image":"unused"})).is_ok());
}
