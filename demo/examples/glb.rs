// Play the exported mesh through raylib's stock glTF animation path.
use figure_motion_raylib::ffi as rl;
use std::{env, ffi::CString};
fn v(x: f32, y: f32, z: f32) -> rl::Vector3 {
    rl::Vector3 { x, y, z }
}
fn main() {
    let mut args = env::args().skip(1);
    let path = CString::new(args.next().expect("expected a local exported GLB path")).unwrap();
    let snapshot = args.next().map(|v| CString::new(v).unwrap());
    // SAFETY: this example owns the context. Access the allocation returned by
    // LoadModelAnimations only for its reported length and release it at exit.
    unsafe {
        let mut flags = rl::ConfigFlags::FLAG_MSAA_4X_HINT as u32;
        if snapshot.is_some() {
            flags |= rl::ConfigFlags::FLAG_WINDOW_HIDDEN as u32
        }
        rl::SetTraceLogLevel(rl::TraceLogLevel::LOG_WARNING as i32);
        rl::SetConfigFlags(flags);
        rl::InitWindow(800, 600, c"GLB / Figure Motion".as_ptr());
        assert!(rl::IsWindowReady());
        let model = rl::LoadModel(path.as_ptr());
        // This target uses CPU skinning. Check the buffers used by the CPU path,
        // as IsModelValid also checks the optional GPU skinning attributes.
        assert!(model.meshCount > 0 && model.materialCount > 0 && !model.meshes.is_null());
        assert!(!model.materials.is_null() && !model.meshMaterial.is_null());
        assert!(!model.boneMatrices.is_null() && !model.currentPose.is_null());
        for mesh in std::slice::from_raw_parts(model.meshes, model.meshCount as usize) {
            assert!(mesh.vertexCount > 0 && !mesh.vertices.is_null() && !mesh.vboId.is_null());
            assert!(!mesh.boneWeights.is_null() && !mesh.boneIndices.is_null());
        }
        let mut count = 0;
        let data = rl::LoadModelAnimations(path.as_ptr(), &mut count);
        assert!(count > 0 && !data.is_null());
        let clips = std::slice::from_raw_parts(data, count as usize);
        println!("{} bones, {} clips", model.skeleton.boneCount, count);
        assert_eq!(model.skeleton.boneCount, 21);
        for a in clips {
            assert!(rl::IsModelAnimationValid(model, *a) && a.keyframeCount > 0);
            rl::UpdateModelAnimation(model, *a, 0.);
        }
        let mut index = 2.min(clips.len() - 1);
        let mut t = 0.0;
        let mut yaw = 50f32;
        rl::SetTargetFPS(60);
        while !rl::WindowShouldClose() {
            if rl::IsKeyPressed(rl::KeyboardKey::KEY_RIGHT as i32) {
                index = (index + 1) % clips.len();
                t = 0.
            }
            if rl::IsKeyPressed(rl::KeyboardKey::KEY_LEFT as i32) {
                index = (index + clips.len() - 1) % clips.len();
                t = 0.
            }
            if rl::IsMouseButtonDown(0) {
                yaw += rl::GetMouseDelta().x * 0.6
            }
            let a = clips[index];
            t = if snapshot.is_some() {
                0.23
            } else {
                t + rl::GetFrameTime()
            };
            let frame = (t * 60.).rem_euclid((a.keyframeCount - 1).max(1) as f32);
            rl::UpdateModelAnimation(model, a, frame);
            let camera = rl::Camera3D {
                position: v(0., 1.64, 5.),
                target: v(0., 0.98, 0.),
                up: v(0., 1., 0.),
                fovy: 2.65,
                projection: rl::CameraProjection::CAMERA_ORTHOGRAPHIC as i32,
            };
            rl::BeginDrawing();
            rl::ClearBackground(rl::Color::new(19, 31, 37, 255));
            rl::BeginMode3D(camera);
            rl::DrawGrid(18, 0.38);
            rl::DrawModelEx(
                model,
                v(0., 0., 0.),
                v(0., 1., 0.),
                yaw,
                v(1., 1., 1.),
                rl::Color::new(255, 255, 255, 255),
            );
            rl::EndMode3D();
            let bytes = a
                .name
                .iter()
                .take_while(|c| **c != 0)
                .map(|&x| x as u8)
                .collect::<Vec<_>>();
            let name = CString::new(format!(
                "GLB    {:02}/{}    {}     <   >",
                index + 1,
                count,
                String::from_utf8_lossy(&bytes)
            ))
            .unwrap();
            rl::DrawText(
                name.as_ptr(),
                24,
                22,
                20,
                rl::Color::new(235, 240, 233, 255),
            );
            if let Some(p) = &snapshot {
                rl::rlDrawRenderBatchActive();
                let im = rl::LoadImageFromScreen();
                let saved = rl::ExportImage(im, p.as_ptr());
                rl::UnloadImage(im);
                rl::EndDrawing();
                assert!(saved);
                break;
            }
            rl::EndDrawing();
        }
        rl::UnloadModelAnimations(data, count);
        rl::UnloadModel(model);
        rl::CloseWindow();
    }
}
