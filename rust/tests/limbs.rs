use figure_motion::{Limb, Pack};

#[test]
fn wrists_and_ankles_follow_reachable_targets_without_stretch() {
    let pack = Pack::from_slice(include_bytes!("../examples/two-clips.json")).unwrap();
    let original = pack.clips()[0].sample(0.);
    for (limb, i) in [
        (Limb::LeftArm, 5),
        (Limb::RightArm, 9),
        (Limb::LeftLeg, 13),
        (Limb::RightLeg, 17),
    ] {
        let mut pose = original;
        let [x, y, z] = pose[i];
        let target = [x, y - 0.25, z + 0.18];
        assert!(pack.reach(&mut pose, limb, target, Some([1., 0., 0.])));
        for (p, t) in pose[i + 2].iter().zip(target) {
            assert!((p - t).abs() < 1e-9);
        }
        assert!(pose[i + 1][0] > x);
        for j in i + 1..=i + 3 {
            let len = pose[j]
                .iter()
                .zip(pose[j - 1])
                .map(|(a, b)| (a - b) * (a - b))
                .sum::<f64>()
                .sqrt();
            assert!((len - pack.lengths()[j]).abs() < 1e-8)
        }
        let before = pose;
        assert!(!pack.reach(&mut pose, limb, [f64::NAN; 3], None));
        assert_eq!(pose, before);
        assert!(!pack.reach(&mut pose, limb, [40., 0., 0.], None));
        assert!(pose[i + 2][0] > before[i + 2][0]);
    }
}
