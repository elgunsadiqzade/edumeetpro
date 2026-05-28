import { useEffect, useRef, useState } from 'react';

export type HandPoint = {
  x: number;
  y: number;
  pinch: boolean;
  open: boolean;
  drawIntent: boolean;
  confidence: number;
  gesture: 'none' | 'write' | 'pinch' | 'open-hand';
};

type Landmark = { x: number; y: number; z?: number };
type Mode = 'whiteboard' | 'model';

type Options = {
  mode?: Mode;
  smoothing?: number;
  minDetectionConfidence?: number;
  minTrackingConfidence?: number;
};

function dist(a: Landmark, b: Landmark) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function raised(tip: Landmark, pip: Landmark, mcp: Landmark, wrist: Landmark) {
  const longEnough = dist(tip, wrist) > dist(pip, wrist) * 1.15;
  const aboveJoint = tip.y < pip.y - 0.012;
  const aboveBase = tip.y < mcp.y - 0.018;
  return longEnough && aboveJoint && aboveBase;
}

function folded(tip: Landmark, pip: Landmark, mcp: Landmark, wrist: Landmark) {
  return dist(tip, wrist) < dist(pip, wrist) * 1.08 || tip.y > mcp.y - 0.005;
}

export function useHandTracking(enabled: boolean, options: Options = {}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const lastPoint = useRef<{ x: number; y: number } | null>(null);
  const stableFrames = useRef(0);
  const lostFrames = useRef(0);
  const [point, setPoint] = useState<HandPoint | null>(null);
  const [supported, setSupported] = useState(true);
  const [status, setStatus] = useState('Söndürülüb');

  useEffect(() => {
    if (!enabled) {
      setPoint(null);
      setStatus('Söndürülüb');
      lastPoint.current = null;
      stableFrames.current = 0;
      lostFrames.current = 0;
      return;
    }

    let camera: { start: () => Promise<void>; stop: () => void } | null = null;
    let hands: {
      setOptions: (v: unknown) => void;
      onResults: (cb: (r: { multiHandLandmarks?: Landmark[][] }) => void) => void;
      send: (v: { image: HTMLVideoElement }) => Promise<void>;
      close?: () => void;
    } | null = null;
    let cancelled = false;

    async function start() {
      try {
        setStatus('AI kamera hazırlanır...');
        const handsModule = await import('@mediapipe/hands');
        const cameraModule = await import('@mediapipe/camera_utils');
        const HandsCtor = (handsModule as any).Hands;
        const CameraCtor = (cameraModule as any).Camera;
        if (!videoRef.current || !HandsCtor || !CameraCtor) throw new Error('MediaPipe unavailable');

        const handsInstance = new HandsCtor({ locateFile: (file: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}` });
        hands = handsInstance;
        handsInstance.setOptions({
          maxNumHands: 1,
          modelComplexity: 1,
          minDetectionConfidence: options.minDetectionConfidence ?? 0.88,
          minTrackingConfidence: options.minTrackingConfidence ?? 0.88
        });

        handsInstance.onResults((results: { multiHandLandmarks?: Landmark[][] }) => {
          const lm = results.multiHandLandmarks?.[0];
          if (!lm) {
            lostFrames.current += 1;
            stableFrames.current = 0;
            if (lostFrames.current > 2) {
              lastPoint.current = null;
              setPoint(null);
              setStatus('Əl görünmür');
            }
            return;
          }
          lostFrames.current = 0;

          const wrist = lm[0];
          const thumbTip = lm[4];
          const indexMcp = lm[5];
          const indexPip = lm[6];
          const indexTip = lm[8];
          const middleMcp = lm[9];
          const middlePip = lm[10];
          const middleTip = lm[12];
          const ringMcp = lm[13];
          const ringPip = lm[14];
          const ringTip = lm[16];
          const pinkyMcp = lm[17];
          const pinkyPip = lm[18];
          const pinkyTip = lm[20];

          const indexUp = raised(indexTip, indexPip, indexMcp, wrist);
          const middleUp = raised(middleTip, middlePip, middleMcp, wrist);
          const ringUp = raised(ringTip, ringPip, ringMcp, wrist);
          const pinkyUp = raised(pinkyTip, pinkyPip, pinkyMcp, wrist);
          const middleDown = folded(middleTip, middlePip, middleMcp, wrist);
          const ringDown = folded(ringTip, ringPip, ringMcp, wrist);
          const pinkyDown = folded(pinkyTip, pinkyPip, pinkyMcp, wrist);
          const pinch = dist(indexTip, thumbTip) < 0.047;
          const open = indexUp && middleUp && ringUp && pinkyUp;

          const writeGesture = indexUp && middleDown && ringDown && pinkyDown && !pinch && !open;
          const modelGesture = open || pinch;
          const gesture: HandPoint['gesture'] = writeGesture ? 'write' : pinch ? 'pinch' : open ? 'open-hand' : 'none';
          const intent = options.mode === 'model' ? modelGesture : writeGesture;
          stableFrames.current = intent ? Math.min(stableFrames.current + 1, 15) : 0;
          const ready = stableFrames.current >= (options.mode === 'model' ? 2 : 4);

          const raw = { x: 1 - indexTip.x, y: indexTip.y };
          const smoothing = options.smoothing ?? 0.78;
          const previous = lastPoint.current ?? raw;
          const smooth = {
            x: previous.x * smoothing + raw.x * (1 - smoothing),
            y: previous.y * smoothing + raw.y * (1 - smoothing)
          };
          lastPoint.current = smooth;

          if (options.mode === 'model') setStatus(ready ? '3D idarə hazırdır' : 'Açıq əl və ya pinch göstərin');
          else setStatus(ready ? 'Yazı hazırdır' : 'Yazmaq üçün yalnız şəhadət barmağını qaldırın');

          setPoint({
            ...smooth,
            pinch,
            open,
            drawIntent: ready,
            confidence: Math.min(1, stableFrames.current / 8),
            gesture
          });
        });

        const cameraInstance = new CameraCtor(videoRef.current, {
          width: 640,
          height: 480,
          onFrame: async () => {
            if (!cancelled && videoRef.current && hands) await hands.send({ image: videoRef.current });
          }
        });
        camera = cameraInstance;
        await cameraInstance.start();
        setSupported(true);
      } catch {
        setSupported(false);
        setStatus('Bu cihazda AI barmaq tanıma işləmədi');
      }
    }

    start();
    return () => {
      cancelled = true;
      camera?.stop();
      hands?.close?.();
    };
  }, [enabled, options.mode, options.smoothing, options.minDetectionConfidence, options.minTrackingConfidence]);

  return { videoRef, point, supported, status };
}
