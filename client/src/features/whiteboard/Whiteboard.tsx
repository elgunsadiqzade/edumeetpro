import { useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { Download, Eraser, Hand, MousePointer2, PenLine, Redo2, Sparkles, Trash2, Undo2, Users } from 'lucide-react';
import { socket } from '../../services/socket';
import { useHandTracking } from '../handTracking/useHandTracking';

type Draw = { room: string; x0: number; y0: number; x1: number; y1: number; cx?: number; cy?: number; color: string; size: number; erase?: boolean; curve?: boolean };

type Props = {
  room: string;
  canDraw: boolean;
  teacher: boolean;
  drawingAllowed?: boolean;
  compact?: boolean;
  onToggleStudentDrawing?: (allowed: boolean) => void;
};

export function Whiteboard({ room, canDraw, teacher, drawingAllowed = true, compact = false, onToggleStudentDrawing }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const lastVelocity = useRef(0);
  const undoStack = useRef<string[]>([]);
  const redoStack = useRef<string[]>([]);
  const [color, setColor] = useState('#0f172a');
  const [size, setSize] = useState(4);
  const [erase, setErase] = useState(false);
  const [finger, setFinger] = useState(false);
  const [notice, setNotice] = useState('');
  const { videoRef, point, supported, status } = useHandTracking(finger, { mode: 'whiteboard', smoothing: 0.72, minDetectionConfidence: 0.9, minTrackingConfidence: 0.9 });

  function getCtx() {
    const c = canvasRef.current;
    const context = c?.getContext('2d');
    return c && context ? { c, context } : null;
  }

  function snapshot() {
    const c = canvasRef.current;
    if (!c) return;
    undoStack.current.push(c.toDataURL('image/png'));
    if (undoStack.current.length > 40) undoStack.current.shift();
    redoStack.current = [];
  }

  function restore(dataUrl: string) {
    const got = getCtx();
    if (!got) return;
    const img = new Image();
    img.onload = () => {
      got.context.clearRect(0, 0, got.c.width, got.c.height);
      got.context.fillStyle = '#ffffff';
      got.context.fillRect(0, 0, got.c.width, got.c.height);
      got.context.drawImage(img, 0, 0, got.c.width, got.c.height);
    };
    img.src = dataUrl;
  }

  function draw(d: Draw, emit = false) {
    const got = getCtx();
    if (!got) return;
    const { c, context } = got;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.strokeStyle = d.erase ? '#ffffff' : d.color;
    context.lineWidth = d.size * devicePixelRatio;
    context.beginPath();
    context.moveTo(d.x0 * c.width, d.y0 * c.height);
    if (d.curve && typeof d.cx === 'number' && typeof d.cy === 'number') {
      context.quadraticCurveTo(d.cx * c.width, d.cy * c.height, d.x1 * c.width, d.y1 * c.height);
    } else {
      context.lineTo(d.x1 * c.width, d.y1 * c.height);
    }
    context.stroke();
    if (emit) socket.emit('whiteboard-draw', d);
  }

  function clear(emit = true) {
    const got = getCtx();
    if (!got) return;
    snapshot();
    got.context.fillStyle = '#ffffff';
    got.context.fillRect(0, 0, got.c.width, got.c.height);
    if (emit) socket.emit('whiteboard-clear', { room });
  }

  function undo() {
    const c = canvasRef.current;
    if (!c || undoStack.current.length === 0) return;
    redoStack.current.push(c.toDataURL('image/png'));
    restore(undoStack.current.pop()!);
  }

  function redo() {
    const c = canvasRef.current;
    if (!c || redoStack.current.length === 0) return;
    undoStack.current.push(c.toDataURL('image/png'));
    restore(redoStack.current.pop()!);
  }

  function save() {
    const c = canvasRef.current;
    if (!c) return;
    const link = document.createElement('a');
    link.download = `whiteboard-${room}.png`;
    link.href = c.toDataURL('image/png');
    link.click();
  }

  useEffect(() => {
    const resize = () => {
      const c = canvasRef.current;
      if (!c) return;
      const previous = c.width && c.height ? c.toDataURL('image/png') : '';
      const r = c.getBoundingClientRect();
      c.width = Math.max(320, Math.floor(r.width * devicePixelRatio));
      c.height = Math.max(240, Math.floor(r.height * devicePixelRatio));
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      if (previous) restore(previous);
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  useEffect(() => {
    const onDraw = (d: Draw) => draw(d);
    const onClear = () => clear(false);
    socket.on('whiteboard-draw', onDraw);
    socket.on('whiteboard-clear', onClear);
    return () => {
      socket.off('whiteboard-draw', onDraw);
      socket.off('whiteboard-clear', onClear);
    };
  }, []);

  useEffect(() => {
    if (!finger || !point || !canDraw || !point.drawIntent) {
      last.current = null;
      lastVelocity.current = 0;
      return;
    }
    const p = { x: Math.min(1, Math.max(0, point.x)), y: Math.min(1, Math.max(0, point.y)) };
    if (!last.current) {
      snapshot();
      last.current = p;
      return;
    }
    const jump = Math.hypot(p.x - last.current.x, p.y - last.current.y);
    const speedSpike = lastVelocity.current > 0 && jump > lastVelocity.current * 5 && jump > 0.035;
    lastVelocity.current = lastVelocity.current * 0.7 + jump * 0.3;
    if (jump > 0.11 || speedSpike) {
      last.current = p;
      return;
    }
    const cx = (last.current.x + p.x) / 2;
    const cy = (last.current.y + p.y) / 2;
    draw({ room, x0: last.current.x, y0: last.current.y, cx: last.current.x, cy: last.current.y, x1: cx, y1: cy, color, size, erase, curve: true }, true);
    last.current = p;
  }, [point, finger, canDraw, color, size, erase, room]);

  function pos(e: PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  }

  return (
    <div className="rounded-[2rem] border border-slate-200 bg-white p-4 text-slate-950 shadow-soft">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-black"><Sparkles className="text-brand-600" size={20} />Elektron lövhə</h2>
          <p className="text-xs text-slate-500">Kameranın yanında • real-time sync • seçilmiş tələbələr • smart AI barmaq yazısı</p>
        </div>
        {!canDraw && <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700">Yazı üçün müəllim icazəsi lazımdır</span>}
      </div>

      <div className="mb-3 grid gap-2 rounded-3xl bg-slate-50 p-2 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        <label className="flex items-center justify-between gap-2 rounded-2xl bg-white px-3 py-2 text-sm font-bold shadow-sm"><span className="inline-flex items-center gap-1"><PenLine size={16} />Rəng</span><input type="color" value={color} onChange={e => setColor(e.target.value)} /></label>
        <label className="flex items-center gap-2 rounded-2xl bg-white px-3 py-2 text-sm font-bold shadow-sm">Ölçü <input className="min-w-0" type="range" min="1" max="24" value={size} onChange={e => setSize(Number(e.target.value))} /></label>
        <button className={`btn-soft ${erase ? 'ring-2 ring-brand-500' : ''}`} onClick={() => setErase(v => !v)}>{erase ? <PenLine size={17} /> : <Eraser size={17} />}{erase ? 'Qələm' : 'Pozan'}</button>
        <button className={`btn-soft ${finger ? 'ring-2 ring-brand-500' : ''}`} onClick={() => setFinger(v => !v)}><Hand size={17} />{finger ? 'Barmaq söndür' : 'Barmaqla yaz'}</button>
        <button className="btn-soft" onClick={undo}><Undo2 size={17} />Undo</button>
        <button className="btn-soft" onClick={redo}><Redo2 size={17} />Redo</button>
        <button className="btn-soft" onClick={save}><Download size={17} />Yadda saxla</button>
        <button className="btn-soft" onClick={() => clear(true)}><Trash2 size={17} />Təmizlə</button>
        {teacher && <button className="btn-soft sm:col-span-2 lg:col-span-1" onClick={() => onToggleStudentDrawing?.(!drawingAllowed)}><Users size={17} />{drawingAllowed ? 'Hamıya yazını bağla' : 'Hamıya yazını aç'}</button>}
      </div>

      {finger && <div className="mb-2 rounded-2xl border border-brand-100 bg-brand-50 px-3 py-2 text-sm text-brand-900"><b>Smart yazı:</b> açıq əl, yumruq və təsadüfi tanıma yazmır. Qısa fasilədə xətti ayırır, sürətli sıçrayışda birləşdirmir. Status: {status}</div>}
      {!supported && <p className="mb-2 rounded-2xl bg-yellow-50 p-2 text-yellow-700">Kamera/hand tracking dəstəklənmədi, mouse/touch fallback aktivdir.</p>}
      {notice && <p className="mb-2 rounded-2xl bg-slate-100 p-2 text-sm text-slate-700">{notice}</p>}

      <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white">
        <canvas
          ref={canvasRef}
          className={`${compact ? 'h-[520px] 2xl:h-[570px]' : 'h-[460px]'} w-full touch-none bg-white`}
          onPointerDown={(e) => { if (!canDraw) { setNotice('Bu otaqda yazı icazəsi müəllim tərəfindən bağlıdır.'); return; } snapshot(); drawing.current = true; last.current = pos(e); }}
          onPointerMove={(e) => {
            if (!drawing.current || !last.current || !canDraw) return;
            const p = pos(e);
            const m = { x: (last.current.x + p.x) / 2, y: (last.current.y + p.y) / 2 };
            draw({ room, x0: last.current.x, y0: last.current.y, cx: last.current.x, cy: last.current.y, x1: m.x, y1: m.y, color, size, erase, curve: true }, true);
            last.current = p;
          }}
          onPointerUp={() => { drawing.current = false; last.current = null; }}
          onPointerLeave={() => { drawing.current = false; last.current = null; }}
        />
        {finger && point && <div className={`pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 shadow-lg ${point.drawIntent ? 'border-emerald-600 bg-emerald-500/20' : 'border-brand-600 bg-brand-500/20'}`} style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }} />}
      </div>
      <video ref={videoRef} className="mt-3 hidden h-24 rounded-2xl" muted playsInline />
      <div className="mt-3 flex items-center gap-2 text-xs text-slate-500"><MousePointer2 size={14} />Mouse/touch həmişə fallback kimi işləyir.</div>
    </div>
  );
}
