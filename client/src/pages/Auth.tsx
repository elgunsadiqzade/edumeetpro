import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../store/auth';
import type { Role } from '../types';

export function Auth({ mode }: { mode: 'login' | 'register' }) {
  const [name, setName] = useState(''); const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [role, setRole] = useState<Role>('student'); const [error, setError] = useState('');
  const auth = useAuth(); const navigate = useNavigate();
  async function submit(e: FormEvent) { e.preventDefault(); setError(''); try { mode === 'login' ? await auth.login(email, password) : await auth.register(name, email, password, role); navigate('/dashboard'); } catch (err: any) { setError(err?.response?.data?.message || 'Xəta baş verdi'); } }
  return <main className="mx-auto flex max-w-md items-center px-4 py-16"><form onSubmit={submit} className="card w-full space-y-4 p-6"><h1 className="text-3xl font-black">{mode === 'login' ? 'Giriş' : 'Qeydiyyat'}</h1>{error && <p className="rounded-2xl bg-red-50 p-3 text-red-700">{error}</p>}{mode === 'register' && <input className="input" placeholder="Ad Soyad" value={name} onChange={e=>setName(e.target.value)} required/>}<input className="input" type="email" placeholder="Email" value={email} onChange={e=>setEmail(e.target.value)} required/><input className="input" type="password" placeholder="Şifrə" value={password} onChange={e=>setPassword(e.target.value)} required/>{mode === 'register' && <select className="input" value={role} onChange={e=>setRole(e.target.value as Role)}><option value="student">Tələbə</option><option value="teacher">Müəllim</option><option value="admin">Admin</option></select>}<button className="btn-primary w-full" disabled={auth.loading}>{mode === 'login' ? 'Daxil ol' : 'Hesab yarat'}</button><p className="text-sm text-slate-600">{mode === 'login' ? <><Link className="font-bold text-brand-600" to="/register">Qeydiyyat</Link> et</> : <><Link className="font-bold text-brand-600" to="/login">Giriş</Link> et</>}</p></form></main>;
}
