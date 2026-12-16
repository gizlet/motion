# Animated GLB export

In [Studio](https://gizlet.github.io/motion/studio.html), select a look and choose **GLB** to export it with every clip in the current project. The public starter project includes 55 clips. The browser and command-line tools share the same encoder.

Run the exporter offline with Node.js and the project's installed `three` dependency.

```sh
node tools/export-glb.js
node tools/export-glb.js --input data/motions.json --output dist/figure-motion.glb
```

Both commands write a self-contained glTF 2.0 file. Positional paths also work. The exporter overwrites the specified file and leaves other files in the output directory intact.

## Choose a look

The browser calls `encodeGlb(pack, finish)` from [src/glb.js](src/glb.js). The CLI uses the default polar white runner.

| Finish | Geometry and materials |
| --- | --- |
| `'ink'` | Tapered black brush strokes, an oval head and a vermilion headband with two swept tails |
| `'chalk'` | Rounded white strokes, two dot eyes and a tilted gold crown |
| `'neon'` | Cyan-to-violet vertex colours, a midnight-blue core and an emissive cyan halo |
| `0`, `1`, `2` | Polar white, obsidian or sunset orange armour |
| `'falcon'` | Night Falcon armour with cyan light strips and orange trim |
| `'unitree'` | Compact silver humanoid with a blue face guide |
| `'optimus'` | Tall white humanoid with a wraparound black face shield |
| `'anatomy'` | Male skeleton study, the original API key |
| `'anatomy-female'` | Female skeleton study, with a narrower shoulder span and a broader, shallower pelvis |
| `3` | The colour-coded control rig exports the default polar white runner |

The armour and character models use the geometry, colours and material parameters shown in Studio. The two humanoid designs are independent studies with no manufacturer affiliation. Finger and toe meshes are weighted to the existing hand and toe joints. For the brightest accents the file uses `KHR_materials_emissive_strength`. Viewers that ignore this extension still show the base emissive colour.

The two anatomical models use the same 21 joints as the other characters. In comparison mode select the left or right model before export. Its shoulder spacing is reflected in both the bind pose and the animation. The original motion JSON remains unchanged. Transitional vertebrae blend the two neighbouring control transforms. The close-up selector and joint overlay only affect the editor view. Export always includes the full skeleton and the current motion pack.

The headband tails and crown move with the head. The paper background, flutter, ink flecks and light trails stay in Studio. The GLB uses standard PBR shading. Enable bloom in your renderer for extra glow. Preserve vertex colours when importing Neon.

## Preview in Blender

1. Import the GLB using **File → Import → glTF 2.0**.
2. Select **Motion rig**, open **Dope Sheet → Action Editor**, and pick an action by its clip ID.
3. Set the timeline start to frame 0. Play a motion or scrub a static pose. Use Material Preview to inspect the selected look.

## Game integration

One skinned mesh shares a T-pose bind and the 21 joints in [FORMAT.md](FORMAT.md). Each look includes its own materials and needs no image files. Large batches are split into primitives of at most 65,535 vertices for 16-bit indices. Keep the identity parent `RigRoot` above the pelvis for raylib 6.0. It is outside the 21-joint skin.

Coordinates use metres, +Y up and +Z forward. Each source clip becomes a glTF animation. Its `extras` include `label`, `loop` and `speed` in metres per second. Apply travel in the controller for in-place locomotion.

The exporter evaluates ankle constraints at each source key, samples motion at 60 Hz or faster, and adds keys near sharp bends. Static poses hold for the clip duration. Preserve both local translation and rotation tracks when importing. The exporter infers limb twist and head facing from the available directions. Foot constraints are baked into the samples, so blending or interpolation can cause slight foot drift.
