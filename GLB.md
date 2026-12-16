# RayMotion robot

In [Studio](https://gizlet.github.io/raymotion/), choose **GLB** to export all clips in the current project. The public starter project includes 31 clips. The browser and command-line tools share the same encoder.

Run the exporter offline with Node.js and the project's installed `three` dependency.

```sh
node tools/export-glb.js
node tools/export-glb.js --input data/motions.json --output dist/figure-motion.glb
```

Both commands write a self-contained glTF 2.0 file. Positional paths also work. The exporter overwrites the specified file and leaves other files in the output directory intact.

## Preview in Blender

1. Import the GLB using **File → Import → glTF 2.0**.
2. Select **Motion rig**, open **Dope Sheet → Action Editor**, and pick an action by its clip ID.
3. Set the timeline start to frame 0. Play a motion or scrub a static pose. Material Preview shows the pearl shell, wraparound visor and illuminated eyes. Mint marks the robot's left limbs and coral marks its right.

## Game integration

One skinned mesh shares a T-pose bind and the 21 joints in [FORMAT.md](FORMAT.md). Hard shells follow the limbs. Weighted trunk sections flex between joints. The eight PBR materials need no image files. Keep the identity parent `RigRoot` above the pelvis for raylib 6.0. It is outside the 21-joint skin.

Coordinates use metres, +Y up and +Z forward. Each source clip becomes a glTF animation. Its `extras` include `label`, `loop` and `speed` in metres per second. Apply travel in the controller for in-place locomotion.

The exporter evaluates ankle constraints at each source key, samples motion at 60 Hz or faster, and adds keys near sharp bends. Static poses hold for the clip duration. Preserve both local translation and rotation tracks when importing. The exporter infers limb twist and head facing from the available directions. Foot constraints are baked into the samples, so blending or interpolation can cause slight foot drift.
