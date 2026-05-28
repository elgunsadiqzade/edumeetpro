import { FormEvent, useEffect, useRef, useState } from 'react';
import { socket } from '../../services/socket';
import type { User } from '../../types';

type Msg = { id?: string; senderName: string; text: string; createdAt?: string };
export function ChatPanel({ room, user }: { room: string; user: User }) {
  const [text, setText] = useState(''); const [messages, setMessages] = useState<Msg[]>([]); const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => { const onMsg = (m: Msg) => setMessages(v => [...v, m]); socket.on('chat-message', onMsg); return () => { socket.off('chat-message', onMsg); }; }, []);
  useEffect(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), [messages]);
  function send(e: FormEvent) { e.preventDefault(); if (!text.trim()) return; socket.emit('chat-message', { room, senderId: user.id, senderName: user.name, text }); setText(''); }
  return <aside className="flex h-full flex-col rounded-3xl border bg-white"><div className="border-b p-4 font-bold">Chat</div><div className="min-h-0 flex-1 space-y-3 overflow-auto p-4">{messages.map((m, i) => <div key={m.id || i} className="rounded-2xl bg-slate-100 p-3"><div className="text-xs font-bold text-slate-500">{m.senderName} {m.createdAt ? new Date(m.createdAt).toLocaleTimeString() : ''}</div><p>{m.text}</p></div>)}<div ref={endRef}/></div><form onSubmit={send} className="flex gap-2 border-t p-3"><input className="input py-2" value={text} onChange={e=>setText(e.target.value)} placeholder="Mesaj yaz..."/><button className="btn-primary">Göndər</button></form></aside>;
}
