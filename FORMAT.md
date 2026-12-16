# Figure Motion 1

A UTF-8 JSON pack contains `{version:1, rig:{names,parents,lengths}, clips:[...]}` and optional metadata. Ignore unknown properties. Names, zero-based parents and lengths in metres are arrays in this exact joint order.

```text
pelvis spine chest neck head shoulderL elbowL wristL handL shoulderR elbowR wristR handR hipL kneeL ankleL toeL hipR kneeR ankleR toeR
-1 0 1 2 3 2 5 6 7 2 9 10 11 0 13 14 15 0 17 18 19
0 .20 .24 .095 .152 .184 .295 .258 .115 .184 .295 .258 .115 .095 .442 .424 .162 .095 .442 .424 .162
```

Coordinates are right-handed. Y points up. A standing actor faces +Z and its anatomical left points toward +X. World-space directions describe bones without axial twist. Each joint's length measures the distance to its parent. The head marks the centre of the skull. The root is the centre of the hips. A renderer may draw additional volume around the skeleton.

Each clip is `{id:string,name:string,loop:boolean,duration:number,frames:[...]}` with a nonempty ID, positive duration in seconds, and at least one key. The first key is at zero. Keys are strictly increasing and the last does not exceed duration. The last pose holds until duration. Include the first pose as the final key to make a seamless loop. Negative loop time uses Euclidean remainder. Other time clamps to [0,duration].

A frame is `{time:number,root:[x,y,z],dirs:[[x,y,z],...],pins?:{L?:[x,y,z],R?:[x,y,z]}}`. The 20 nonzero direction vectors correspond to joints 1 through 20. Normalize each vector. At a given time interpolate the root linearly, then slerp each world-space direction with the same linear fraction. For dot > .9995 use normalized lerp. For dot < -.9995 use an orthogonal route via the normalized cross of the first vector and X when |first.x| < .9, else Y. Use two slerps with that vector at t=.5. Endpoints must match exactly. For other vectors use the shortest great-circle arc. Perform forward kinematics by adding each direction scaled by the joint length to the parent's position.

Pins are ankle positions in the same coordinates. Solve them after forward kinematics. If both keys pin a side interpolate the targets linearly. If one does, lerp the unpinned FK ankle to that target with the pin's blend weight (1-t or t). Use the line from hip to target as axis, falling back to hip-to-FK-ankle or -Y for zero length. Clamp distance to [abs(thigh-shin)+1e-6,thigh+shin-1e-6]. Project the FK knee relative to the hip perpendicular to this axis to select bend direction. If the projection has length <1e-5, project +Z or, for |axis.z|>.95, +X. The knee is at the cosine-law distance along the axis plus the perpendicular height in the bend direction. Translate the toe by the change in ankle position. Do not stretch bones to satisfy unreachable pins. Blend two unsolved poses with the same method, then solve once.

The rig is shared by all clips. Pose reference landmarks, image names and detection scores do not drive the runtime. The pack works without image files, machine learning libraries, or a network.

The optional clip property `speed` is signed travel in metres per second. Omission means zero. For a blend of two already interpolated contact states, weight each target by its contact weight times the blend factor of its source. Divide by the sum and use the sum as the final contact weight. When both weights are zero, skip the constraint. Runtime contact weights are transient and are not serialized.
