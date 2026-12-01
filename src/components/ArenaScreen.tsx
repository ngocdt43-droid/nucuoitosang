import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Crown,
  Flame,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import type {
  BattleDuration,
  CrownWinner,
  DetectedPlayerFace,
  RoundOutcome,
  RoundPhase,
} from '../types/game';
import { detectSidesFromVideo, initSmileDetector } from '../utils/smileDetector';
import { soundEngine } from '../utils/soundEffects';
import { EffectsCanvas, type EffectsCanvasHandle } from './EffectsCanvas';
import { SetupModal } from './SetupModal';
import { LeaderboardModal } from './LeaderboardModal';

interface ArenaScreenProps {
  leftName: string;
  rightName: string;
  queue: string[];
  winners: CrownWinner[];
  roundNumber: number;
  onUpdatePlayers: (left: string, right: string, queue: string[]) => void;
  onRecordWinner: (winner: CrownWinner) => void;
  onAdvanceQueue: (winnerSide: 'left' | 'right') => void;
  onFinishSession: (persistentPlayerName: string) => void;
}

const DURATIONS: BattleDuration[] = [3, 5, 8];
const LOVE_POWER_THRESHOLD = 75;
const CROWN_IMAGE_SRC = '/assets/aistudio/image_ba1666db.png';

function extractCrownSprite(img: HTMLImageElement): HTMLCanvasElement | null {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (!w || !h) return null;

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = w;
  srcCanvas.height = h;
  const srcCtx = srcCanvas.getContext('2d');
  if (!srcCtx) return null;

  srcCtx.drawImage(img, 0, 0);
  const imgData = srcCtx.getImageData(0, 0, w, h);
  const data = imgData.data;

  const isSky = (r: number, g: number, b: number) =>
    (b > r + 14 && b > 125) ||
    (r > 218 && g > 228 && b > 235 && Math.abs(r - b) < 28);

  const isHair = (r: number, g: number, b: number) =>
    (Math.max(r, g, b) < 122 && r - b < 55 && r - g < 40) ||
    (r < 190 && g - b < 42 && b > 65);

  const isCrownPixel = (x: number, y: number, r: number, g: number, b: number) => {
    // Exclude top-left poster sleeve/badge snippet and far-side floating petals
    if (x <= w * 0.33 && y <= h * 0.13) return false;
    if (x < w * 0.17 || x > w * 0.9) return false;
    if (isSky(r, g, b) || isHair(r, g, b)) return false;

    const isGold = r > 155 && g > 95 && r - b > 75 && g - b > 35;
    const isGoldHighlight =
      r > 215 && g > 185 && b < 175 && r - b > 45;
    const isRuby = r > 120 && r - g > 55 && r - b > 55;
    return isGold || isGoldHighlight || isRuby;
  };

  // Flood-fill connected crown body from its central golden band
  const comp = new Uint8Array(w * h);
  const seedX = Math.round(w * 0.54);
  const seedY = Math.round(h * 0.51);
  const stack: number[] = [seedX, seedY];
  comp[seedY * w + seedX] = 1;

  while (stack.length > 0) {
    const cy = stack.pop()!;
    const cx = stack.pop()!;
    const neighbors = [
      [cx + 1, cy],
      [cx - 1, cy],
      [cx, cy + 1],
      [cx, cy - 1],
    ];
    for (const [nx, ny] of neighbors) {
      if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
      const idx = ny * w + nx;
      if (comp[idx]) continue;
      const p = idx * 4;
      if (isCrownPixel(nx, ny, data[p], data[p + 1], data[p + 2])) {
        comp[idx] = 1;
        stack.push(nx, ny);
      }
    }
  }

  // Fill enclosed interior holes (gems, rivets, dark accents inside crown)
  const exterior = new Uint8Array(w * h);
  const extStack: number[] = [];
  for (let x = 0; x < w; x++) {
    if (!comp[x]) {
      exterior[x] = 1;
      extStack.push(x, 0);
    }
    const bottomIdx = (h - 1) * w + x;
    if (!comp[bottomIdx]) {
      exterior[bottomIdx] = 1;
      extStack.push(x, h - 1);
    }
  }
  for (let y = 0; y < h; y++) {
    const leftIdx = y * w;
    if (!comp[leftIdx] && !exterior[leftIdx]) {
      exterior[leftIdx] = 1;
      extStack.push(0, y);
    }
    const rightIdx = y * w + (w - 1);
    if (!comp[rightIdx] && !exterior[rightIdx]) {
      exterior[rightIdx] = 1;
      extStack.push(w - 1, y);
    }
  }

  while (extStack.length > 0) {
    const cy = extStack.pop()!;
    const cx = extStack.pop()!;
    const neighbors = [
      [cx + 1, cy],
      [cx - 1, cy],
      [cx, cy + 1],
      [cx, cy - 1],
    ];
    for (const [nx, ny] of neighbors) {
      if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
      const idx = ny * w + nx;
      if (!comp[idx] && !exterior[idx]) {
        exterior[idx] = 1;
        extStack.push(nx, ny);
      }
    }
  }

  let keptCount = 0;
  for (let i = 0; i < w * h; i++) {
    if (!exterior[i]) {
      comp[i] = 1;
      keptCount++;
    }
  }
  if (keptCount < 100) return null;

  // Apply clean alpha mask with subtle 1px edge feathering
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const p = idx * 4;
      if (!comp[idx]) {
        data[p + 3] = 0;
        continue;
      }
      let nCount = 0;
      if (x > 0 && comp[idx - 1]) nCount++;
      if (x < w - 1 && comp[idx + 1]) nCount++;
      if (y > 0 && comp[idx - w]) nCount++;
      if (y < h - 1 && comp[idx + w]) nCount++;
      if (nCount <= 1) {
        data[p + 3] = 0;
      } else if (nCount < 4) {
        data[p + 3] = Math.round(255 * (0.45 + nCount * 0.14));
      } else {
        data[p + 3] = 255;
      }
    }
  }
  srcCtx.putImageData(imgData, 0, 0);

  // Deskew crown (~15.2 deg tilt in source asset) so its base sits horizontally level
  const padW = Math.ceil(w * 1.45);
  const padH = Math.ceil(h * 1.55);
  const rotCanvas = document.createElement('canvas');
  rotCanvas.width = padW;
  rotCanvas.height = padH;
  const rotCtx = rotCanvas.getContext('2d');
  if (!rotCtx) return null;

  rotCtx.translate(padW / 2, padH / 2);
  rotCtx.rotate(-0.265);
  rotCtx.drawImage(srcCanvas, -w / 2, -h / 2);

  // Trim to tight bounding box
  const rotData = rotCtx.getImageData(0, 0, padW, padH).data;
  let minX = padW;
  let maxX = 0;
  let minY = padH;
  let maxY = 0;
  for (let y = 0; y < padH; y++) {
    for (let x = 0; x < padW; x++) {
      if (rotData[(y * padW + x) * 4 + 3] > 16) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX <= minX || maxY <= minY) return null;

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = cropW;
  outCanvas.height = cropH;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return null;

  outCtx.drawImage(rotCanvas, minX, minY, cropW, cropH, 0, 0, cropW, cropH);
  return outCanvas;
}

function getSmileLabel(score: number): string {
  if (score >= 85) return 'RẠNG RỠ!';
  if (score >= LOVE_POWER_THRESHOLD) return 'LOVE POWER!';
  if (score >= 45) return 'Tươi tắn!';
  return 'Cười lên nào!';
}

export function ArenaScreen({
  leftName,
  rightName,
  queue,
  winners,
  roundNumber,
  onUpdatePlayers,
  onRecordWinner,
  onAdvanceQueue,
  onFinishSession,
}: ArenaScreenProps) {
  const [duration, setDuration] = useState<BattleDuration>(5);
  const [phase, setPhase] = useState<RoundPhase>('IDLE');
  const [countdownText, setCountdownText] = useState<string>('');
  const [battleRemaining, setBattleRemaining] = useState<number>(5);

  const [leftScore, setLeftScore] = useState<number>(0);
  const [rightScore, setRightScore] = useState<number>(0);
  const [leftDetected, setLeftDetected] = useState<boolean>(false);
  const [rightDetected, setRightDetected] = useState<boolean>(false);

  const [outcome, setOutcome] = useState<RoundOutcome | null>(null);
  const [petalsActive, setPetalsActive] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);

  // Show setup modal immediately on first arrival if user hasn't customized names yet
  const [showSetupModal, setShowSetupModal] = useState<boolean>(true);
  const [showLeaderboardModal, setShowLeaderboardModal] = useState<boolean>(false);

  // Camera & AI states
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [aiReady, setAiReady] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const faceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const effectsRef = useRef<EffectsCanvasHandle | null>(null);
  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const crownSpriteRef = useRef<HTMLCanvasElement | null>(null);

  // Refs for real-time 30fps loop without re-subscribing
  const phaseRef = useRef<RoundPhase>(phase);
  const outcomeRef = useRef<RoundOutcome | null>(outcome);
  const leftNameRef = useRef<string>(leftName);
  const rightNameRef = useRef<string>(rightName);
  const durationRef = useRef<BattleDuration>(duration);
  const roundNumberRef = useRef<number>(roundNumber);

  const smoothLeftRef = useRef<number>(0);
  const smoothRightRef = useRef<number>(0);
  const smoothCrownRef = useRef<{
    x: number;
    y: number;
    width: number;
    roll: number;
    initialized: boolean;
  }>({ x: 0, y: 0, width: 0, roll: 0, initialized: false });
  const leftSamplesRef = useRef<number[]>([]);
  const rightSamplesRef = useRef<number[]>([]);
  const lastFireworkLeftRef = useRef<number>(0);
  const lastFireworkRightRef = useRef<number>(0);

  useEffect(() => {
    phaseRef.current = phase;
    if (phase !== 'RESULT') {
      smoothCrownRef.current.initialized = false;
    }
  }, [phase]);

  useEffect(() => {
    outcomeRef.current = outcome;
  }, [outcome]);

  useEffect(() => {
    leftNameRef.current = leftName;
  }, [leftName]);

  useEffect(() => {
    rightNameRef.current = rightName;
  }, [rightName]);

  useEffect(() => {
    durationRef.current = duration;
  }, [duration]);

  useEffect(() => {
    roundNumberRef.current = roundNumber;
  }, [roundNumber]);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Trình duyệt không hỗ trợ truy cập camera.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch {
      setCameraError(
        'Chưa mở được camera. Vui lòng cấp quyền Camera trên trình duyệt rồi bấm thử lại.'
      );
    }
  }, []);

  // Initialize camera & MediaPipe FaceLandmarker on mount
  useEffect(() => {
    void startCamera();

    let cancelled = false;
    initSmileDetector()
      .then((detector) => {
        if (!cancelled) {
          landmarkerRef.current = detector;
          setAiReady(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAiError('Không thể tải bộ nhận diện khuôn mặt. Vui lòng tải lại trang.');
        }
      });

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [startCamera]);

  // Preload & isolate uploaded crown sprite for winner head-tracking
  useEffect(() => {
    let active = true;
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      if (!active) return;
      const sprite = extractCrownSprite(img);
      if (sprite) {
        crownSpriteRef.current = sprite;
      }
    };
    img.src = CROWN_IMAGE_SRC;
    return () => {
      active = false;
    };
  }, []);

  // Draw Friendly Crown anchored to winner's head & following body/head movement
  const drawCrownOnHead = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      anchorX: number,
      anchorY: number,
      crownW: number,
      roll: number,
      nowMs: number
    ) => {
      const sprite = crownSpriteRef.current;
      const bobOffset = Math.sin(nowMs / 210) * 3.5;

      if (sprite) {
        const w = Math.max(125, crownW * 1.12);
        const h = w * (sprite.height / sprite.width);

        ctx.save();
        ctx.translate(anchorX, anchorY);
        ctx.rotate(roll);
        ctx.translate(0, bobOffset);

        ctx.shadowColor = 'rgba(255, 185, 45, 0.85)';
        ctx.shadowBlur = 22;
        ctx.drawImage(sprite, -w / 2, -h * 0.82, w, h);

        // Twinkling sparkles flanking the crown
        ctx.shadowBlur = 0;
        const pulse = 0.65 + 0.35 * Math.sin(nowMs / 160);
        ctx.fillStyle = `rgba(255, 255, 255, ${pulse.toFixed(2)})`;
        ctx.font = `800 ${Math.round(w * 0.17)}px "Be Vietnam Pro", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('✦', -w * 0.56, -h * 0.72);
        ctx.fillText('✦', w * 0.56, -h * 0.72);

        ctx.restore();
        return;
      }

      const w = Math.max(110, crownW);
      const h = w * 0.62;

      ctx.save();
      ctx.translate(anchorX, anchorY);
      ctx.rotate(roll);
      ctx.translate(0, bobOffset);

      // Soft golden aura behind crown
      ctx.shadowColor = 'rgba(255, 169, 40, 0.95)';
      ctx.shadowBlur = 24;

      // Crown body path (bottom center at (0, 0) resting right on top of head)
      const bandH = h * 0.22;
      const halfW = w / 2;
      const baseTop = -bandH;

      const grad = ctx.createLinearGradient(-halfW, -h, halfW, 0);
      grad.addColorStop(0, '#FF6B00');
      grad.addColorStop(0.5, '#FFD43B');
      grad.addColorStop(1, '#FF8811');

      ctx.beginPath();
      ctx.moveTo(-halfW * 0.86, 0);
      ctx.lineTo(-halfW, -h * 0.72); // far left peak
      ctx.lineTo(-halfW * 0.48, -h * 0.42);
      ctx.lineTo(-halfW * 0.34, -h * 0.88); // mid-left peak
      ctx.lineTo(-halfW * 0.14, -h * 0.48);
      ctx.lineTo(0, -h * 1.05); // center royal peak
      ctx.lineTo(halfW * 0.14, -h * 0.48);
      ctx.lineTo(halfW * 0.34, -h * 0.88); // mid-right peak
      ctx.lineTo(halfW * 0.48, -h * 0.42);
      ctx.lineTo(halfW, -h * 0.72); // far right peak
      ctx.lineTo(halfW * 0.86, 0);
      ctx.closePath();

      ctx.fillStyle = grad;
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineJoin = 'round';
      ctx.stroke();

      // Base band strip
      ctx.fillStyle = '#FF6B00';
      ctx.beginPath();
      ctx.roundRect(-halfW * 0.86, baseTop, halfW * 1.72, bandH, 8);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();

      // Tip pearls/gems on each peak
      const tips: Array<[number, number, number, string]> = [
        [-halfW, -h * 0.72, w * 0.055, '#FFFFFF'],
        [-halfW * 0.34, -h * 0.88, w * 0.065, '#FFF3BF'],
        [0, -h * 1.05, w * 0.085, '#FFFFFF'],
        [halfW * 0.34, -h * 0.88, w * 0.065, '#FFF3BF'],
        [halfW, -h * 0.72, w * 0.055, '#FFFFFF'],
      ];

      for (const [tx, ty, r, color] of tips) {
        ctx.beginPath();
        ctx.arc(tx, ty, r, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#FF6B00';
        ctx.stroke();
      }

      // Center white diamond jewel inside crown
      const jewelY = -h * 0.38;
      const jr = w * 0.085;
      ctx.beginPath();
      ctx.moveTo(0, jewelY - jr);
      ctx.lineTo(jr * 0.85, jewelY);
      ctx.lineTo(0, jewelY + jr);
      ctx.lineTo(-jr * 0.85, jewelY);
      ctx.closePath();
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#FF6B00';
      ctx.stroke();

      // Twinkling sparkles flanking the crown
      const pulse = 0.65 + 0.35 * Math.sin(nowMs / 160);
      ctx.fillStyle = `rgba(255, 255, 255, ${pulse.toFixed(2)})`;
      ctx.font = `800 ${Math.round(w * 0.19)}px "Be Vietnam Pro", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✦', -halfW * 1.15, -h * 0.85);
      ctx.fillText('✦', halfW * 1.15, -h * 0.85);

      ctx.restore();
    },
    []
  );

  // Draw face tracking frame, direct smile score badge, and winner's head-tracked crown
  const drawFaceOverlays = useCallback(
    (
      leftFace: DetectedPlayerFace | null,
      rightFace: DetectedPlayerFace | null,
      nowMs: number
    ) => {
      const canvas = faceCanvasRef.current;
      const video = videoRef.current;
      if (!canvas || !video || video.videoWidth === 0 || video.videoHeight === 0) return;

      const cw = canvas.clientWidth;
      const ch = canvas.clientHeight;
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, cw, ch);

      // Compute exact object-cover transform so boxes & crown hug faces accurately
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const scale = Math.max(cw / vw, ch / vh);
      const renderedW = vw * scale;
      const renderedH = vh * scale;
      const offsetX = (cw - renderedW) / 2;
      const offsetY = (ch - renderedH) / 2;

      const isResult = phaseRef.current === 'RESULT';
      const winnerSide = isResult ? outcomeRef.current?.winnerSide ?? null : null;

      const renderFace = (
        face: DetectedPlayerFace | null,
        score: number,
        strokeColor: string,
        playerLabel: string,
        isWinner: boolean
      ) => {
        if (!face) return;
        const x = offsetX + face.box.x * renderedW;
        const y = offsetY + face.box.y * renderedH;
        const w = face.box.width * renderedW;
        const h = face.box.height * renderedH;

        ctx.save();
        // Glowing outer frame
        ctx.strokeStyle = isWinner ? '#FFD43B' : strokeColor;
        ctx.lineWidth = isWinner || score >= LOVE_POWER_THRESHOLD ? 6 : 4;
        ctx.shadowColor = isWinner ? '#FFD43B' : strokeColor;
        ctx.shadowBlur = isWinner || score >= LOVE_POWER_THRESHOLD ? 20 : 8;

        const radius = 18;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, radius);
        ctx.stroke();

        // Direct on-face badge (hidden above head if winner wears the crown on top, shown below box instead!)
        ctx.shadowBlur = 0;
        const badgeText = isWinner
          ? `${playerLabel} · VƯƠNG MIỆN THÂN THIỆN`
          : `${playerLabel}: ${score} · ${getSmileLabel(score)}`;
        ctx.font = '800 26px "Be Vietnam Pro", sans-serif';
        const metrics = ctx.measureText(badgeText);
        const padX = 16;
        const badgeW = metrics.width + padX * 2;
        const badgeH = 44;
        const badgeX = Math.max(10, Math.min(cw - badgeW - 10, x + w / 2 - badgeW / 2));
        const badgeY = isWinner
          ? Math.min(ch - badgeH - 12, y + h + 12)
          : Math.max(10, y - badgeH - 10);

        ctx.fillStyle =
          isWinner || score >= LOVE_POWER_THRESHOLD
            ? 'rgba(249, 115, 22, 0.88)'
            : 'rgba(13, 68, 178, 0.72)';
        ctx.beginPath();
        ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 12);
        ctx.fill();

        ctx.strokeStyle = isWinner ? '#FFD43B' : strokeColor;
        ctx.lineWidth = 2.5;
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badgeText, badgeX + badgeW / 2, badgeY + badgeH / 2 + 1);
        ctx.restore();
      };

      // Hide face-tracking bounding boxes & badges once the crown appears in RESULT so screenshots are clean
      if (!isResult) {
        renderFace(
          leftFace,
          Math.round(smoothLeftRef.current),
          '#FF7A18',
          leftNameRef.current,
          false
        );
        renderFace(
          rightFace,
          Math.round(smoothRightRef.current),
          '#38BDF8',
          rightNameRef.current,
          false
        );
      }

      // Render dynamic head-tracking crown on winner's head during RESULT
      if (isResult && winnerSide) {
        const winnerFace = winnerSide === 'left' ? leftFace : rightFace;
        if (winnerFace) {
          const { foreheadX, foreheadY, headWidth, headHeight, roll } =
            winnerFace.headPose;
          const headHpx = headHeight * renderedH;
          const rawCrownW = headWidth * renderedW * 1.18;
          // Offset slightly above forehead landmark along head's tilted "up" axis
          const liftPx = headHpx * 0.16;
          const targetX =
            offsetX + foreheadX * renderedW + Math.sin(roll) * liftPx;
          const targetY =
            offsetY + foreheadY * renderedH - Math.cos(roll) * liftPx;

          const smooth = smoothCrownRef.current;
          if (!smooth.initialized) {
            smooth.x = targetX;
            smooth.y = targetY;
            smooth.width = rawCrownW;
            smooth.roll = roll;
            smooth.initialized = true;
          } else {
            const alpha = 0.45;
            smooth.x = smooth.x + (targetX - smooth.x) * alpha;
            smooth.y = smooth.y + (targetY - smooth.y) * alpha;
            smooth.width = smooth.width + (rawCrownW - smooth.width) * alpha;
            smooth.roll = smooth.roll + (roll - smooth.roll) * alpha;
          }
        }

        if (smoothCrownRef.current.initialized) {
          drawCrownOnHead(
            ctx,
            smoothCrownRef.current.x,
            smoothCrownRef.current.y,
            smoothCrownRef.current.width,
            smoothCrownRef.current.roll,
            nowMs
          );
        }
      }
    },
    [drawCrownOnHead]
  );

  // Real-time detection loop
  useEffect(() => {
    let rafId = 0;
    let lastVideoTime = -1;

    const tick = (nowMs: number) => {
      const video = videoRef.current;
      const landmarker = landmarkerRef.current;

      if (
        video &&
        landmarker &&
        video.readyState >= 2 &&
        video.currentTime !== lastVideoTime
      ) {
        lastVideoTime = video.currentTime;
        const detected = detectSidesFromVideo(landmarker, video, nowMs);

        if (detected.left) {
          smoothLeftRef.current =
            smoothLeftRef.current * 0.35 + detected.left.smileScore * 0.65;
          setLeftDetected(true);
        } else {
          smoothLeftRef.current = smoothLeftRef.current * 0.7;
          setLeftDetected(false);
        }

        if (detected.right) {
          smoothRightRef.current =
            smoothRightRef.current * 0.35 + detected.right.smileScore * 0.65;
          setRightDetected(true);
        } else {
          smoothRightRef.current = smoothRightRef.current * 0.7;
          setRightDetected(false);
        }

        const currLeft = Math.round(smoothLeftRef.current);
        const currRight = Math.round(smoothRightRef.current);
        setLeftScore(currLeft);
        setRightScore(currRight);

        // Sample scores during active battle
        if (phaseRef.current === 'BATTLING') {
          if (detected.left) {
            leftSamplesRef.current.push(detected.left.smileScore);
          }
          if (detected.right) {
            rightSamplesRef.current.push(detected.right.smileScore);
          }
        }

        // Launch LOVE POWER fireworks when smiling super brightly!
        if (phaseRef.current !== 'RESULT' && phaseRef.current !== 'TIE') {
          if (detected.left && currLeft >= LOVE_POWER_THRESHOLD) {
            if (nowMs - lastFireworkLeftRef.current > 240) {
              lastFireworkLeftRef.current = nowMs;
              effectsRef.current?.burstFirework('left', currLeft >= 90 ? 1.4 : 1);
              if (phaseRef.current === 'BATTLING') {
                soundEngine.playFireworkSpark();
              }
            }
          }
          if (detected.right && currRight >= LOVE_POWER_THRESHOLD) {
            if (nowMs - lastFireworkRightRef.current > 240) {
              lastFireworkRightRef.current = nowMs;
              effectsRef.current?.burstFirework('right', currRight >= 90 ? 1.4 : 1);
              if (phaseRef.current === 'BATTLING') {
                soundEngine.playFireworkSpark();
              }
            }
          }
        }

        drawFaceOverlays(detected.left, detected.right, nowMs);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [drawFaceOverlays]);

  const finishBattle = useCallback(() => {
    const leftSamples = leftSamplesRef.current;
    const rightSamples = rightSamplesRef.current;

    const leftPeak = leftSamples.length > 0 ? Math.max(...leftSamples) : 0;
    const leftAvg =
      leftSamples.length > 0
        ? leftSamples.reduce((a, b) => a + b, 0) / leftSamples.length
        : 0;
    const leftFinal = Number((0.7 * leftPeak + 0.3 * leftAvg).toFixed(1));

    const rightPeak = rightSamples.length > 0 ? Math.max(...rightSamples) : 0;
    const rightAvg =
      rightSamples.length > 0
        ? rightSamples.reduce((a, b) => a + b, 0) / rightSamples.length
        : 0;
    const rightFinal = Number((0.7 * rightPeak + 0.3 * rightAvg).toFixed(1));

    const isTie = Math.abs(leftFinal - rightFinal) < 0.5;

    if (isTie) {
      soundEngine.playTieSound();
      setOutcome({
        roundNumber: roundNumberRef.current,
        leftName: leftNameRef.current,
        rightName: rightNameRef.current,
        leftPeak,
        leftAverage: leftAvg,
        leftFinal,
        rightPeak,
        rightAverage: rightAvg,
        rightFinal,
        isTie: true,
        winnerSide: null,
        winnerName: null,
        loserSide: null,
        loserName: null,
      });
      setPhase('TIE');
      return;
    }

    const winnerSide = leftFinal > rightFinal ? 'left' : 'right';
    const loserSide = winnerSide === 'left' ? 'right' : 'left';
    const winnerName =
      winnerSide === 'left' ? leftNameRef.current : rightNameRef.current;
    const loserName =
      loserSide === 'left' ? leftNameRef.current : rightNameRef.current;

    const winnerPeak = winnerSide === 'left' ? leftPeak : rightPeak;
    const winnerAvg = winnerSide === 'left' ? leftAvg : rightAvg;
    const winnerFinal = winnerSide === 'left' ? leftFinal : rightFinal;

    soundEngine.playVictoryFanfare();
    setPetalsActive(true);
    effectsRef.current?.burstFirework(winnerSide, 1.8);

    onRecordWinner({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: winnerName,
      score: winnerFinal,
      peak: winnerPeak,
      average: winnerAvg,
      roundNumber: roundNumberRef.current,
      defeatedName: loserName,
      timestamp: Date.now(),
    });

    setOutcome({
      roundNumber: roundNumberRef.current,
      leftName: leftNameRef.current,
      rightName: rightNameRef.current,
      leftPeak,
      leftAverage: leftAvg,
      leftFinal,
      rightPeak,
      rightAverage: rightAvg,
      rightFinal,
      isTie: false,
      winnerSide,
      winnerName,
      loserSide,
      loserName,
    });
    setPhase('RESULT');
  }, [onRecordWinner]);

  // Countdown + battle timer driver
  useEffect(() => {
    if (phase !== 'COUNTDOWN' && phase !== 'BATTLING') return;

    if (phase === 'COUNTDOWN') {
      setCountdownText('3');
      soundEngine.playCountdownBeep(3);

      const t1 = window.setTimeout(() => {
        setCountdownText('2');
        soundEngine.playCountdownBeep(2);
      }, 900);

      const t2 = window.setTimeout(() => {
        setCountdownText('1');
        soundEngine.playCountdownBeep(1);
      }, 1800);

      const t3 = window.setTimeout(() => {
        setCountdownText('CƯỜI THẬT TƯƠI!');
        soundEngine.playGoChime();
      }, 2700);

      const t4 = window.setTimeout(() => {
        leftSamplesRef.current = [];
        rightSamplesRef.current = [];
        setBattleRemaining(durationRef.current);
        setPhase('BATTLING');
      }, 3350);

      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
        clearTimeout(t3);
        clearTimeout(t4);
      };
    }

    if (phase === 'BATTLING') {
      const startTime = performance.now();
      const totalMs = durationRef.current * 1000;

      const interval = window.setInterval(() => {
        const elapsed = performance.now() - startTime;
        const leftMs = Math.max(0, totalMs - elapsed);
        setBattleRemaining(leftMs / 1000);
        if (leftMs <= 0) {
          clearInterval(interval);
          finishBattle();
        }
      }, 50);

      return () => clearInterval(interval);
    }
  }, [phase, finishBattle]);

  const startRound = useCallback(() => {
    if (phaseRef.current === 'COUNTDOWN' || phaseRef.current === 'BATTLING') return;
    setPetalsActive(false);
    setOutcome(null);
    setPhase('COUNTDOWN');
  }, []);

  const handleContinueAfterResult = useCallback(() => {
    if (!outcome || !outcome.winnerSide || !outcome.loserName) return;
    soundEngine.playClick();
    setPetalsActive(false);
    setOutcome(null);

    if (queue.length > 0) {
      onAdvanceQueue(outcome.winnerSide);
      setPhase('IDLE');
    } else {
      soundEngine.playSummaryFanfare();
      onFinishSession(outcome.loserName);
    }
  }, [outcome, queue.length, onAdvanceQueue, onFinishSession]);

  // Global Spacebar handler (disabled while modals are open or typing in inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || showSetupModal || showLeaderboardModal) {
        return;
      }
      e.preventDefault();

      if (phaseRef.current === 'IDLE' || phaseRef.current === 'TIE') {
        startRound();
      } else if (phaseRef.current === 'RESULT') {
        handleContinueAfterResult();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showSetupModal, showLeaderboardModal, startRound, handleContinueAfterResult]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
    if (!next) soundEngine.playClick();
  };

  return (
    <div className="bg-smile-glass-overlay relative flex h-screen w-full flex-col overflow-hidden text-white">
      <EffectsCanvas ref={effectsRef} petalsActive={petalsActive} />

      {/* Top Navigation & Controls Bar */}
      <header className="surface-navy-glass relative z-20 flex flex-wrap items-center justify-between gap-4 border-b border-white/25 px-6 py-3">
        <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
          <Crown className="h-9 w-9 text-orange-500" />
          <h1 className="font-display text-[32px] font-extrabold tracking-tight text-white">
            <span className="text-orange-400">SMILE BATTLE</span> · Vòng {roundNumber}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Duration selector (3s / 5s / 8s) */}
          <div
            className="flex items-center gap-1 rounded-2xl border border-white/25 bg-[#0c48b8]/45 p-1.5"
            role="group"
            aria-label="Chọn thời gian cười"
          >
            {DURATIONS.map((d) => {
              const active = duration === d;
              return (
                <button
                  key={d}
                  type="button"
                  disabled={phase === 'COUNTDOWN' || phase === 'BATTLING'}
                  onClick={() => {
                    soundEngine.playClick();
                    setDuration(d);
                  }}
                  className={`min-h-[52px] whitespace-nowrap rounded-xl px-5 py-2 text-[26px] font-bold transition-colors ${
                    active
                      ? 'bg-orange-500 text-white shadow-md'
                      : 'text-white/80 hover:bg-white/10 hover:text-white'
                  } disabled:opacity-50`}
                >
                  {d}s
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={phase === 'COUNTDOWN' || phase === 'BATTLING'}
            onClick={() => {
              soundEngine.playClick();
              setShowSetupModal(true);
            }}
            className="inline-flex min-h-[56px] items-center gap-2.5 whitespace-nowrap rounded-2xl border border-white/20 bg-white/10 px-5 py-2 text-[26px] font-bold text-white transition-colors hover:bg-orange-500 disabled:opacity-50"
          >
            <Users className="h-7 w-7 text-orange-400" />
            <span>Tên & Hàng chờ ({queue.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setShowLeaderboardModal(true);
            }}
            className="inline-flex min-h-[56px] items-center gap-2.5 whitespace-nowrap rounded-2xl border border-white/20 bg-white/10 px-5 py-2 text-[26px] font-bold text-white transition-colors hover:bg-orange-500"
          >
            <Trophy className="h-7 w-7 text-orange-400" />
            <span>Tỏa sáng ({winners.length})</span>
          </button>

          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-white transition-colors hover:bg-orange-500"
          >
            {muted ? (
              <VolumeX className="h-7 w-7 text-orange-400" />
            ) : (
              <Volume2 className="h-7 w-7 text-white" />
            )}
          </button>
        </div>
      </header>

      {/* Main Split-Screen Camera Arena */}
      <main className="relative flex-1 overflow-hidden p-3">
        <div className="relative h-full w-full overflow-hidden rounded-3xl border border-white/30 bg-[#0c46b8]/30 shadow-2xl">
          {/* Live Mirrored Video */}
          <video
            ref={videoRef}
            playsInline
            muted
            className="h-full w-full scale-x-[-1] object-cover"
          />

          {/* Face Tracking & Live Score Canvas */}
          <canvas
            ref={faceCanvasRef}
            className="pointer-events-none absolute inset-0 z-10 h-full w-full"
          />

          {/* Left Colored Frame */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 left-0 z-10 w-1/2 rounded-l-3xl border-4 border-r-0 transition-shadow ${
              phase === 'RESULT' && outcome?.winnerSide === 'left'
                ? 'border-yellow-400 shadow-[inset_0_0_48px_rgba(250,204,21,0.45)]'
                : 'border-orange-500 shadow-[inset_0_0_28px_rgba(249,115,22,0.28)]'
            }`}
          />

          {/* Right Colored Frame */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 right-0 z-10 w-1/2 rounded-r-3xl border-4 border-l-0 transition-shadow ${
              phase === 'RESULT' && outcome?.winnerSide === 'right'
                ? 'border-yellow-400 shadow-[inset_0_0_48px_rgba(250,204,21,0.45)]'
                : 'border-sky-400 shadow-[inset_0_0_28px_rgba(56,189,248,0.28)]'
            }`}
          />

          {/* Center Yellow Dividing Line (Vạch vàng chia đôi) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-1/2 z-20 w-1.5 -translate-x-1/2 bg-yellow-400 shadow-[0_0_20px_rgba(250,204,21,0.9)]"
          />

          {/* Left Player Name & Live Meter */}
          <div className="pointer-events-none absolute left-5 top-5 z-20 flex flex-col items-start gap-2">
            <div className="surface-navy-glass rounded-2xl border-2 border-orange-500 px-6 py-3">
              <p className="text-[26px] font-semibold leading-none text-orange-400">
                BÊN TRÁI
              </p>
              <p className="font-display mt-1 max-w-[340px] truncate text-[34px] font-extrabold leading-tight text-white">
                {leftName}
              </p>
            </div>
            {!leftDetected && !cameraError && aiReady && phase !== 'RESULT' && (
              <div className="surface-navy-glass rounded-xl border border-white/20 px-4 py-2 text-[26px] font-medium text-white/90">
                Đứng vào nửa trái nhé
              </div>
            )}
          </div>

          {/* Right Player Name & Live Meter */}
          <div className="pointer-events-none absolute right-5 top-5 z-20 flex flex-col items-end gap-2 text-right">
            <div className="surface-navy-glass rounded-2xl border-2 border-sky-400 px-6 py-3">
              <p className="text-[26px] font-semibold leading-none text-sky-300">
                BÊN PHẢI
              </p>
              <p className="font-display mt-1 max-w-[340px] truncate text-[34px] font-extrabold leading-tight text-white">
                {rightName}
              </p>
            </div>
            {!rightDetected && !cameraError && aiReady && phase !== 'RESULT' && (
              <div className="surface-navy-glass rounded-xl border border-white/20 px-4 py-2 text-[26px] font-medium text-white/90">
                Đứng vào nửa phải nhé
              </div>
            )}
          </div>

          {/* Left & Right Smile Meters (hidden on RESULT/TIE so Result Card has clean unobstructed space) */}
          {phase !== 'RESULT' && phase !== 'TIE' && (
            <>
              <div className="pointer-events-none absolute bottom-5 left-5 z-20 w-[calc(50%-36px)] max-w-md">
                <div className="surface-navy-glass rounded-2xl border border-orange-500/70 p-4">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-[26px] font-bold text-white">
                      <Flame className="h-7 w-7 text-orange-500" />
                      Độ tươi
                    </span>
                    <span className="font-mono-num text-[32px] font-extrabold text-orange-400">
                      {leftScore}/100
                    </span>
                  </div>
                  <div className="h-6 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-orange-500 to-yellow-400 transition-[width] duration-100"
                      style={{ width: `${leftScore}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="pointer-events-none absolute bottom-5 right-5 z-20 w-[calc(50%-36px)] max-w-md">
                <div className="surface-navy-glass rounded-2xl border border-sky-400/70 p-4">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-[26px] font-bold text-white">
                      <Flame className="h-7 w-7 text-orange-500" />
                      Độ tươi
                    </span>
                    <span className="font-mono-num text-[32px] font-extrabold text-sky-300">
                      {rightScore}/100
                    </span>
                  </div>
                  <div className="h-6 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-400 to-white transition-[width] duration-100"
                      style={{ width: `${rightScore}%` }}
                    />
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Camera Error / Loading Overlay */}
          {cameraError && (
            <div className="surface-navy-deep absolute inset-0 z-30 flex flex-col items-center justify-center gap-6 p-8 text-center">
              <Camera className="h-16 w-16 text-orange-500" />
              <p className="max-w-2xl text-[28px] font-semibold text-white">
                {cameraError}
              </p>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  void startCamera();
                }}
                className="inline-flex min-h-[68px] items-center gap-3 whitespace-nowrap rounded-2xl bg-orange-500 px-9 py-4 text-[28px] font-extrabold text-white transition-colors hover:bg-orange-400"
              >
                <RefreshCw className="h-8 w-8 text-white" />
                <span>Thử kết nối lại camera</span>
              </button>
            </div>
          )}

          {!cameraError && !aiReady && !aiError && (
            <div className="surface-navy-glass absolute left-1/2 top-6 z-30 -translate-x-1/2 rounded-2xl border border-white/20 px-6 py-3 text-[26px] font-semibold text-white">
              Đang bật AI đo nụ cười...
            </div>
          )}

          {aiError && (
            <div className="surface-navy-deep absolute left-1/2 top-6 z-30 -translate-x-1/2 rounded-2xl border border-orange-500 px-6 py-3 text-[26px] font-semibold text-orange-300">
              {aiError}
            </div>
          )}

          {/* Countdown 3 - 2 - 1 -> CƯỜI THẬT TƯƠI! */}
          {phase === 'COUNTDOWN' && (
            <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-[#093ba0]/30 backdrop-blur-[2px]">
              <div className="surface-navy-deep animate-pulse-ring rounded-3xl border-4 border-orange-500 px-14 py-8 text-center shadow-2xl">
                <p className="font-display text-[56px] font-extrabold tracking-tight text-white md:text-[84px]">
                  {countdownText}
                </p>
              </div>
            </div>
          )}

          {/* Active Battle Timer */}
          {phase === 'BATTLING' && (
            <div className="pointer-events-none absolute left-1/2 top-5 z-30 flex -translate-x-1/2 flex-col items-center gap-2">
              <div className="surface-navy-deep flex items-center gap-4 rounded-2xl border-2 border-orange-500 px-8 py-3 shadow-xl">
                <Sparkles className="h-8 w-8 text-orange-500" />
                <span className="font-display text-[32px] font-extrabold text-white">
                  CƯỜI THẬT TƯƠI!
                </span>
                <span className="font-mono-num text-[38px] font-extrabold text-orange-400">
                  {battleRemaining.toFixed(1)}s
                </span>
              </div>
              <div className="h-3 w-80 overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-full bg-orange-500 transition-[width] duration-75"
                  style={{ width: `${(battleRemaining / duration) * 100}%` }}
                />
              </div>
            </div>
          )}

          {/* Tie Rematch Overlay */}
          {phase === 'TIE' && outcome && (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#09399b]/48 p-6 backdrop-blur-md">
              <div className="surface-navy-deep flex w-full max-w-3xl flex-col items-center gap-6 rounded-3xl border-2 border-orange-500 p-8 text-center shadow-2xl">
                <RotateCcw className="h-14 w-14 text-orange-500" />
                <h2 className="font-display text-[40px] font-extrabold text-white">
                  HÒA NHAU RỒI! CƯỜI LẠI NÀO!
                </h2>
                <p className="text-[28px] text-white/90">
                  {outcome.leftName}:{' '}
                  <span className="font-mono-num font-extrabold text-orange-400">
                    {outcome.leftFinal.toFixed(1)}
                  </span>{' '}
                  điểm · {outcome.rightName}:{' '}
                  <span className="font-mono-num font-extrabold text-sky-300">
                    {outcome.rightFinal.toFixed(1)}
                  </span>{' '}
                  điểm
                </p>
                <p className="text-[26px] text-white/80">
                  Hai bạn chênh nhau dưới 0,5 điểm nên cùng thi đấu lại lượt này nhé!
                </p>
                <button
                  type="button"
                  onClick={startRound}
                  className="inline-flex min-h-[72px] items-center gap-3 whitespace-nowrap rounded-2xl bg-orange-500 px-10 py-4 text-[28px] font-extrabold text-white shadow-xl transition-colors hover:bg-orange-400"
                >
                  <Play className="h-8 w-8 fill-white text-white" />
                  <span>Cười lại ngay (Space)</span>
                </button>
              </div>
            </div>
          )}

          {/* Winner & Friendly Crown Celebration Card placed on the loser's half so the winner's head & moving crown stay 100% visible */}
          {phase === 'RESULT' && outcome && !outcome.isTie && (
            <div
              className={`absolute bottom-4 z-30 max-h-[calc(100%-120px)] w-[calc(50%-32px)] max-w-2xl overflow-y-auto ${
                outcome.winnerSide === 'left' ? 'right-4' : 'left-4'
              }`}
            >
              <div className="surface-navy-deep flex flex-col items-center gap-3 rounded-3xl border-2 border-orange-500 p-5 text-center shadow-2xl">
                <div className="flex items-center justify-center gap-2">
                  <Crown className="h-7 w-7 shrink-0 text-orange-500" />
                  <h2 className="font-display whitespace-nowrap text-[24px] font-extrabold leading-tight text-orange-400 sm:text-[26px] xl:text-[28px]">
                    VƯƠNG MIỆN THÂN THIỆN
                  </h2>
                </div>

                <p className="font-display text-[28px] font-extrabold leading-snug text-white sm:text-[30px]">
                  <span className="block">Chúc mừng {outcome.winnerName}</span>
                  <span className="block">tỏa sáng!</span>
                </p>

                {/* Formula breakdown */}
                <div className="grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div
                    className={`rounded-2xl border-2 p-3.5 text-left ${
                      outcome.winnerSide === 'left'
                        ? 'border-orange-500 bg-orange-500/20'
                        : 'border-white/20 bg-white/5'
                    }`}
                  >
                    <p className="truncate text-[24px] font-extrabold text-white">
                      {outcome.leftName}{' '}
                      {outcome.winnerSide === 'left' ? '· Thắng' : '· Ở lại'}
                    </p>
                    <p className="font-mono-num mt-0.5 text-[28px] font-extrabold text-orange-400">
                      {outcome.leftFinal.toFixed(1)} điểm
                    </p>
                    <p className="mt-0.5 text-[22px] text-white/85">
                      Max {outcome.leftPeak} · TB {outcome.leftAverage.toFixed(1)}
                    </p>
                  </div>

                  <div
                    className={`rounded-2xl border-2 p-3.5 text-left ${
                      outcome.winnerSide === 'right'
                        ? 'border-orange-500 bg-orange-500/20'
                        : 'border-white/20 bg-white/5'
                    }`}
                  >
                    <p className="truncate text-[24px] font-extrabold text-white">
                      {outcome.rightName}{' '}
                      {outcome.winnerSide === 'right' ? '· Thắng' : '· Ở lại'}
                    </p>
                    <p className="font-mono-num mt-0.5 text-[28px] font-extrabold text-sky-300">
                      {outcome.rightFinal.toFixed(1)} điểm
                    </p>
                    <p className="mt-0.5 text-[22px] text-white/85">
                      Max {outcome.rightPeak} · TB {outcome.rightAverage.toFixed(1)}
                    </p>
                  </div>
                </div>

                <p className="text-[24px] leading-snug text-white/90">
                  {queue.length > 0 ? (
                    <>
                      <span className="font-bold text-white">{queue[0]}</span> sẽ vào
                      chỗ của{' '}
                      <span className="font-bold text-orange-400">
                        {outcome.winnerName}
                      </span>{' '}
                      để đấu với{' '}
                      <span className="font-bold text-white">{outcome.loserName}</span>.
                    </>
                  ) : (
                    <>
                      Hàng chờ đã hết! Bấm để xem{' '}
                      <span className="font-bold text-orange-400">Màn tổng kết</span>!
                    </>
                  )}
                </p>

                <button
                  type="button"
                  onClick={handleContinueAfterResult}
                  className="inline-flex min-h-[58px] w-full items-center justify-center gap-3 whitespace-nowrap rounded-2xl bg-orange-500 px-6 py-3 text-[26px] font-extrabold text-white shadow-xl transition-colors hover:bg-orange-400"
                >
                  <Crown className="h-7 w-7 shrink-0 text-white" />
                  <span>
                    {queue.length > 0
                      ? 'Vào lượt tiếp theo (Space)'
                      : 'Xem màn tổng kết (Space)'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Bottom Action Bar */}
      <footer className="surface-navy-glass relative z-20 flex flex-wrap items-center justify-between gap-4 border-t border-white/15 px-6 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <Users className="h-8 w-8 shrink-0 text-orange-500" />
          <p className="truncate text-[26px] font-semibold text-white/90">
            {queue.length > 0
              ? `Tiếp theo: ${queue.slice(0, 3).join(', ')}${
                  queue.length > 3 ? ` (+${queue.length - 3})` : ''
                }`
              : 'Hàng chờ đang trống · Có thể thêm người hoặc đấu ngay'}
          </p>
        </div>

        <button
          type="button"
          disabled={phase === 'COUNTDOWN' || phase === 'BATTLING' || Boolean(cameraError)}
          onClick={startRound}
          className="inline-flex min-h-[64px] shrink-0 items-center justify-center gap-3 whitespace-nowrap rounded-2xl bg-orange-500 px-10 py-3 text-[28px] font-extrabold text-white shadow-[0_10px_28px_rgba(249,115,22,0.4)] transition-all hover:bg-orange-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Play className="h-8 w-8 fill-white text-white" />
          <span>Bắt đầu (Space)</span>
        </button>
      </footer>

      {showSetupModal && (
        <SetupModal
          leftName={leftName}
          rightName={rightName}
          queue={queue}
          canClose={true}
          onApply={(nextLeft, nextRight, nextQueue) => {
            onUpdatePlayers(nextLeft, nextRight, nextQueue);
            setShowSetupModal(false);
          }}
          onClose={() => setShowSetupModal(false)}
        />
      )}

      {showLeaderboardModal && (
        <LeaderboardModal
          winners={winners}
          queue={queue}
          onClose={() => setShowLeaderboardModal(false)}
          onFinishEarly={() => {
            setShowLeaderboardModal(false);
            soundEngine.playSummaryFanfare();
            const fallbackLoser =
              outcome?.loserName ||
              winners[winners.length - 1]?.defeatedName ||
              rightName;
            onFinishSession(fallbackLoser);
          }}
        />
      )}
    </div>
  );
}
