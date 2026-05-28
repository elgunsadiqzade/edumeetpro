import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Box, Hand, MonitorUp, Shield, Video, Wand2 } from 'lucide-react';

const features = [
  ['Canlı dərs', Video, 'Kamera, mikrofon, ekran paylaşımı və real-time iştirakçı siyahısı.'],
  ['3D modellər', Box, 'GLB, GLTF, OBJ və STL faylları dərsdə paylaşılır və idarə olunur.'],
  ['Əl izləmə', Hand, 'Barmaq və pinch jestləri ilə model və lövhə idarəsi.'],
  ['Ağ lövhə', Wand2, 'Çəkmə, yazı, pozan, undo/redo və Socket.IO sinxronizasiya.'],
  ['Admin panel', Shield, 'İstifadəçi, görüş, fayl və statistikaların idarə olunması.'],
  ['Təhsil axını', MonitorUp, 'Müəllim və tələbə rolları üçün ayrı səlahiyyətlər.']
] as const;

export function Landing() {
  return <main>
    <section className="mx-auto grid max-w-7xl gap-10 px-4 py-16 lg:grid-cols-2 lg:py-24">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <p className="mb-4 inline-flex rounded-full bg-brand-100 px-4 py-2 font-semibold text-brand-900">Online təhsil üçün premium platforma</p>
        <h1 className="text-4xl font-black tracking-tight text-slate-950 md:text-6xl">Google Meet rahatlığı, ağıllı sinif funksiyaları ilə.</h1>
        <p className="mt-6 text-lg leading-8 text-slate-600">Video dərslər, chat, 3D model vizualizasiya, əl jestləri və real-time elektron lövhə bir yerdə.</p>
        <div className="mt-8 flex flex-wrap gap-3"><Link className="btn-primary" to="/register">Qeydiyyat</Link><Link className="btn-soft" to="/login">Giriş</Link><Link className="btn-soft" to="/dashboard">Görüş yarat / qoşul</Link></div>
      </motion.div>
      <div className="card overflow-hidden bg-gradient-to-br from-brand-600 to-brand-900 p-5 text-white">
        <div className="grid grid-cols-2 gap-3">
          {['Teacher cam','Student cam','3D Model','Whiteboard'].map((x, i) => <div key={x} className={`rounded-3xl bg-white/15 p-4 backdrop-blur ${i===2?'col-span-2 h-44':''}`}><p className="font-bold">{x}</p><div className="mt-4 h-24 rounded-2xl bg-white/20" /></div>)}
        </div>
      </div>
    </section>
    <section className="mx-auto grid max-w-7xl gap-4 px-4 pb-16 md:grid-cols-2 lg:grid-cols-3">{features.map(([title, Icon, text]) => <div className="card p-6" key={title}><Icon className="mb-4 text-brand-600"/><h3 className="text-xl font-bold">{title}</h3><p className="mt-2 text-slate-600">{text}</p></div>)}</section>
  </main>;
}
