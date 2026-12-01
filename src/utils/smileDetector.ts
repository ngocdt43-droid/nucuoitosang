import {
  FaceLandmarker,
  FilesetResolver,
  type FaceLandmarkerResult,
} from '@mediapipe/tasks-vision';
import type { DetectedPlayerFace, Side } from '../types/game';

const LOCAL_WASM_PATH = '/mediapipe/wasm';
const LOCAL_MODEL_PATH = '/mediapipe/face_landmarker.task';

let landmarkerInstance: FaceLandmarker | null = null;
let initPromise: Promise<FaceLandmarker> | null = null;

export async function initSmileDetector(): Promise<FaceLandmarker> {
  if (landmarkerInstance) return landmarkerInstance;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const vision = await FilesetResolver.forVisionTasks(LOCAL_WASM_PATH);
    try {
      landmarkerInstance = await FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: LOCAL_MODEL_PATH,
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numFaces: 4,
        outputFaceBlendshapes: true,
        minFaceDetectionConfidence: 0.45,
        minFacePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      });
    } catch {
      landmarkerInstance = await FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: LOCAL_MODEL_PATH,
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        numFaces: 4,
        outputFaceBlendshapes: true,
        minFaceDetectionConfidence: 0.45,
        minFacePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      });
    }
    return landmarkerInstance;
  })();

  return initPromise;
}

function getBlendshapeScore(
  categories: Array<{ categoryName: string; score: number }>,
  name: string
): number {
  const found = categories.find((c) => c.categoryName === name);
  return found ? found.score : 0;
}

function computeSmileFromBlendshapes(
  categories: Array<{ categoryName: string; score: number }>
): number {
  const smileLeft = getBlendshapeScore(categories, 'mouthSmileLeft');
  const smileRight = getBlendshapeScore(categories, 'mouthSmileRight');
  const cheekLeft = getBlendshapeScore(categories, 'cheekSquintLeft');
  const cheekRight = getBlendshapeScore(categories, 'cheekSquintRight');
  const jawOpen = getBlendshapeScore(categories, 'jawOpen');

  const smileAvg = (smileLeft + smileRight) / 2;
  const cheekAvg = (cheekLeft + cheekRight) / 2;

  // Subtract neutral resting baseline (~0.04) and map smoothly to 0..100
  const base = Math.max(0, smileAvg - 0.04) / 0.78;
  const cheekBonus = smileAvg > 0.25 ? cheekAvg * 0.16 : 0;
  const laughBonus = smileAvg > 0.38 ? Math.min(jawOpen, 0.45) * 0.08 : 0;

  const normalized = Math.min(1, Math.pow(Math.min(1.15, base), 0.88) + cheekBonus + laughBonus);
  return Math.round(Math.max(0, Math.min(100, normalized * 100)));
}

export function detectSidesFromVideo(
  landmarker: FaceLandmarker,
  video: HTMLVideoElement,
  timestampMs: number
): { left: DetectedPlayerFace | null; right: DetectedPlayerFace | null } {
  const result: FaceLandmarkerResult = landmarker.detectForVideo(video, timestampMs);

  const leftCandidates: Array<DetectedPlayerFace & { area: number }> = [];
  const rightCandidates: Array<DetectedPlayerFace & { area: number }> = [];

  const landmarksList = result.faceLandmarks || [];
  const blendshapesList = result.faceBlendshapes || [];

  for (let i = 0; i < landmarksList.length; i++) {
    const landmarks = landmarksList[i];
    if (!landmarks || landmarks.length === 0) continue;

    let minX = 1;
    let maxX = 0;
    let minY = 1;
    let maxY = 0;

    for (const pt of landmarks) {
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }

    // Pad the bounding box slightly for a cleaner visual frame around the face
    const rawW = maxX - minX;
    const rawH = maxY - minY;
    const padX = rawW * 0.14;
    const padYTop = rawH * 0.22;
    const padYBot = rawH * 0.1;

    const clampedMinX = Math.max(0, minX - padX);
    const clampedMaxX = Math.min(1, maxX + padX);
    const clampedMinY = Math.max(0, minY - padYTop);
    const clampedMaxY = Math.min(1, maxY + padYBot);

    // Mirror X coordinate so screen-left matches user's mirrored video view
    const screenX = 1 - clampedMaxX;
    const width = clampedMaxX - clampedMinX;
    const height = clampedMaxY - clampedMinY;
    const screenCenterX = screenX + width / 2;

    // Extract forehead anchor & head roll in mirrored screen coordinates
    const foreheadPt = landmarks[10] || { x: (minX + maxX) / 2, y: minY };
    const eyeLeftScreen = landmarks[263] || { x: maxX, y: minY + rawH * 0.35 };
    const eyeRightScreen = landmarks[33] || { x: minX, y: minY + rawH * 0.35 };

    const pLeftX = 1 - eyeLeftScreen.x;
    const pLeftY = eyeLeftScreen.y;
    const pRightX = 1 - eyeRightScreen.x;
    const pRightY = eyeRightScreen.y;
    const roll = Math.atan2(pRightY - pLeftY, pRightX - pLeftX);

    const headPose = {
      foreheadX: 1 - foreheadPt.x,
      foreheadY: foreheadPt.y,
      headWidth: rawW,
      headHeight: rawH,
      roll,
    };

    const categories = blendshapesList[i]?.categories || [];
    const smileScore = computeSmileFromBlendshapes(categories);

    const side: Side = screenCenterX < 0.5 ? 'left' : 'right';
    const candidate = {
      side,
      box: {
        x: screenX,
        y: clampedMinY,
        width,
        height,
      },
      headPose,
      smileScore,
      area: width * height,
    };

    if (side === 'left') {
      leftCandidates.push(candidate);
    } else {
      rightCandidates.push(candidate);
    }
  }

  leftCandidates.sort((a, b) => b.area - a.area);
  rightCandidates.sort((a, b) => b.area - a.area);

  return {
    left: leftCandidates[0]
      ? {
          side: 'left',
          box: leftCandidates[0].box,
          headPose: leftCandidates[0].headPose,
          smileScore: leftCandidates[0].smileScore,
        }
      : null,
    right: rightCandidates[0]
      ? {
          side: 'right',
          box: rightCandidates[0].box,
          headPose: rightCandidates[0].headPose,
          smileScore: rightCandidates[0].smileScore,
        }
      : null,
  };
}
