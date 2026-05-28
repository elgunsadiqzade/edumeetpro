import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useLoader } from '@react-three/fiber';
import { OrbitControls, Center, Html, Text, useTexture } from '@react-three/drei';
import { ImagePlus, Maximize2, Move3D, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import * as THREE from 'three';
import { API_URL } from '../../services/api';
import { socket } from '../../services/socket';
import { useHandTracking } from '../handTracking/useHandTracking';

type Transform = { scale: number; position: [number, number, number]; rotation: [number, number, number] };

type Props = {
  room?: string;
  filePath?: string;
  extension?: string;
  canControl?: boolean;
};

const initialTransform: Transform = { scale: 1, position: [0, 0, 0], rotation: [0, 0, 0] };
const modelExts = ['.glb', '.gltf', '.obj', '.stl'];
const imageExts = ['.png', '.jpg', '.jpeg', '.webp'];

function LoadedModel({ url, ext, transform }: { url: string; ext: string; transform: Transform }) {
  const gltf = ext === '.glb' || ext === '.gltf' ? useLoader(GLTFLoader, url) : null;
  const obj = ext === '.obj' ? useLoader(OBJLoader, url) : null;
  const stl = ext === '.stl' ? useLoader(STLLoader, url) : null;
  const common = { scale: transform.scale, position: transform.position, rotation: transform.rotation } as const;
  if (gltf) return <primitive object={gltf.scene} {...common} />;
  if (obj) return <primitive object={obj} {...common} />;
  if (stl) return <mesh {...common}><primitive object={stl} attach="geometry" /><meshStandardMaterial color="#94a3b8" metalness={0.15} roughness={0.45} /></mesh>;
  return null;
}

function ImageReliefModel({ url, transform }: { url: string; transform: Transform }) {
  const texture = useTexture(url);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return <group scale={transform.scale} position={transform.position} rotation={transform.rotation}>
    <mesh position={[0, 0, 0.04]}>
      <boxGeometry args={[3.2, 2.05, 0.08, 48, 32, 2]} />
      <meshStandardMaterial map={texture} displacementMap={texture} displacementScale={0.12} roughness={0.48} metalness={0.02} />
    </mesh>
    <mesh position={[0, 0, -0.07]}>
      <boxGeometry args={[3.35, 2.2, 0.12]} />
      <meshStandardMaterial color="#e2e8f0" roughness={0.8} />
    </mesh>
    <Text position={[0, -1.32, 0.12]} fontSize={0.105} color="#0f172a" anchorX="center" anchorY="middle" maxWidth={3.1}>
      Şəkil 3D izah panelinə çevrildi: döndür, zoom et və dərsdə obyekt kimi göstər.
    </Text>
  </group>;
}

export function ModelViewer({ room, filePath, extension, canControl = true }: Props) {
  const [transform, setTransform] = useState<Transform>(initialTransform);
  const [hand, setHand] = useState(false);
  const lastHand = useRef<{ x: number; y: number; pinch: boolean } | null>(null);
  const { videoRef, point, supported, status } = useHandTracking(hand, { mode: 'model', smoothing: 0.74 });
  const url = useMemo(() => filePath ? `${API_URL}${filePath}` : '', [filePath]);
  const ext = extension?.toLowerCase() || '';
  const isImage = imageExts.includes(ext);

  function updateTransform(next: Transform, emit = true) {
    setTransform(next);
    if (emit && room && canControl) socket.emit('model-transform-update', { room, transform: next });
  }

  function patch(fn: (t: Transform) => Transform) {
    if (!canControl) return;
    updateTransform(fn(transform));
  }

  useEffect(() => {
    const onUpdate = (data: { transform: Transform }) => {
      if (data?.transform) setTransform(data.transform);
    };
    socket.on('model-transform-update', onUpdate);
    return () => { socket.off('model-transform-update', onUpdate); };
  }, []);

  useEffect(() => {
    if (!hand || !point?.drawIntent || !canControl) {
      lastHand.current = null;
      return;
    }
    const prev = lastHand.current;
    lastHand.current = { x: point.x, y: point.y, pinch: point.pinch };
    if (!prev) return;
    const dx = point.x - prev.x;
    const dy = point.y - prev.y;
    if (Math.hypot(dx, dy) > 0.18) return;
    if (point.pinch) {
      patch(t => ({ ...t, scale: Math.min(6, Math.max(0.2, t.scale + (-dy * 4))) }));
    } else if (point.open) {
      patch(t => ({ ...t, rotation: [t.rotation[0] + dy * 3, t.rotation[1] + dx * 4, t.rotation[2]] }));
    }
  }, [point, hand, canControl]);

  if (!filePath || !extension) {
    return <div className="flex h-[420px] items-center justify-center rounded-[2rem] border border-dashed border-slate-300 bg-slate-50 text-center text-slate-500"><div><Move3D className="mx-auto mb-3 text-slate-400" size={36} /><b>3D model və ya şəkil paylaşılmayıb</b><p className="text-sm">Müəllim 3D fayl paylaşa və ya adi şəkli 3D izah paneli kimi göstərə bilər.</p></div></div>;
  }
  if (![...modelExts, ...imageExts].includes(ext)) return <div className="rounded-3xl bg-red-50 p-5 text-red-700">Bu fayl dəstəklənmir. 3D üçün .glb/.gltf/.obj/.stl, şəkil üçün .png/.jpg/.webp istifadə edin.</div>;

  return <div className="space-y-3">
    <div className="h-[420px] overflow-hidden rounded-[2rem] border border-slate-200 bg-slate-950 shadow-inner">
      <Canvas camera={{ position: [3, 2, 4], fov: 50 }}>
        <ambientLight intensity={0.85} />
        <directionalLight position={[5, 5, 5]} intensity={1.2} />
        <pointLight position={[-3, 2, -2]} intensity={0.5} />
        <gridHelper args={[10, 10]} />
        <Suspense fallback={<Html center><div className="rounded-2xl bg-white px-4 py-2 text-sm font-bold text-slate-800 shadow">Model yüklənir...</div></Html>}>
          <Center>{isImage ? <ImageReliefModel url={url} transform={transform} /> : <LoadedModel url={url} ext={ext} transform={transform} />}</Center>
        </Suspense>
        <OrbitControls makeDefault enableDamping dampingFactor={0.08} />
      </Canvas>
    </div>

    {isImage && <div className="rounded-2xl border border-brand-100 bg-brand-50 px-3 py-2 text-sm text-brand-900"><ImagePlus className="mr-1 inline" size={16} /><b>Şəkil 3D izah paneli:</b> bu real AI 3D mesh generasiyası deyil, dərsdə izah üçün şəkli 3D relyef/kart obyektinə çevirir. Real foto-to-3D AI üçün serverə ayrıca model/API qoşmaq olar.</div>}

    <div className="flex flex-wrap items-center gap-2 rounded-3xl bg-slate-50 p-2">
      <button className="btn-soft" disabled={!canControl} onClick={() => patch(t => ({ ...t, rotation: [t.rotation[0], t.rotation[1] - 0.25, t.rotation[2]] }))}>Sola döndür</button>
      <button className="btn-soft" disabled={!canControl} onClick={() => patch(t => ({ ...t, rotation: [t.rotation[0], t.rotation[1] + 0.25, t.rotation[2]] }))}>Sağa döndür</button>
      <button className="btn-soft" disabled={!canControl} onClick={() => patch(t => ({ ...t, scale: Math.min(6, t.scale * 1.15) }))}><ZoomIn size={17} />Zoom +</button>
      <button className="btn-soft" disabled={!canControl} onClick={() => patch(t => ({ ...t, scale: Math.max(0.2, t.scale / 1.15) }))}><ZoomOut size={17} />Zoom -</button>
      <button className="btn-soft" disabled={!canControl} onClick={() => updateTransform(initialTransform)}><RotateCcw size={17} />Reset</button>
      <button className="btn-soft" onClick={() => document.querySelector('canvas')?.requestFullscreen()}><Maximize2 size={17} />Fullscreen</button>
      <button className={`btn-soft ${hand ? 'ring-2 ring-brand-500' : ''}`} disabled={!canControl} onClick={() => setHand(v => !v)}>Əl ilə idarə</button>
    </div>
    {hand && <p className="rounded-2xl bg-brand-50 px-3 py-2 text-sm text-brand-900"><b>3D hand control:</b> açıq əl ilə modeli döndür, pinch ilə zoom et. Status: {status}</p>}
    {!supported && <p className="rounded-2xl bg-yellow-50 px-3 py-2 text-sm text-yellow-700">Hand tracking bu cihazda işləmədi. Manual düymələr aktivdir.</p>}
    <video ref={videoRef} className="hidden h-20 rounded-xl" muted playsInline />
  </div>;
}
