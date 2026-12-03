// MediaPipe Pose Landmarker (Tasks Vision 1.2.2 — sama dengan versi Python saat training).
import { FilesetResolver, PoseLandmarker } from "../vendor/mediapipe/vision_bundle.mjs";

let fileset = null;

export async function createPose(variant = "full", delegate = "GPU", numPoses = 1) {
  fileset ??= await FilesetResolver.forVisionTasks("vendor/mediapipe/wasm");
  try {
    const lm = await PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: `assets/pose_landmarker_${variant}.task`, delegate },
      runningMode: "VIDEO",
      numPoses,
    });
    return { landmarker: lm, delegate, variant };
  } catch (err) {
    if (delegate === "GPU") return createPose(variant, "CPU", numPoses);
    throw err;
  }
}

