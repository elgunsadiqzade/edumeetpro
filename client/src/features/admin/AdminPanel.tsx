import { useEffect, useState } from 'react';
import { api } from '../../services/api';

type UserRow = { _id: string; name: string; email: string; role: 'student' | 'teacher' | 'admin' };
type Stats = { totalUsers: number; totalMeetings: number; totalUploadedModels: number; activeMeetings: number };

export function AdminPanel() {
  const [stats, setStats] = useState<Stats | null>(null); const [users, setUsers] = useState<UserRow[]>([]); const [error, setError] = useState('');
  async function load() { const [s, u] = await Promise.all([api.get('/admin/stats'), api.get('/users')]); setStats(s.data); setUsers(u.data); }
  useEffect(() => { load().catch(() => setError('Admin məlumatları yüklənmədi')); }, []);
  async function role(id: string, r: UserRow['role']) { await api.patch(`/users/${id}/role`, { role: r }); load(); }
  async function del(id: string) { if (!confirm('İstifadəçini silmək istəyirsiniz?')) return; await api.delete(`/users/${id}`); load(); }
  return <main className="mx-auto max-w-7xl px-4 py-8"><h1 className="mb-6 text-3xl font-black">Admin panel</h1>{error && <p className="rounded-2xl bg-red-50 p-3 text-red-700">{error}</p>}<div className="grid gap-4 md:grid-cols-4">{stats && Object.entries(stats).map(([k,v]) => <div key={k} className="card p-5"><p className="text-sm text-slate-500">{k}</p><p className="text-3xl font-black">{v}</p></div>)}</div><div className="card mt-6 overflow-hidden"><table className="w-full text-left text-sm"><thead className="bg-slate-50"><tr><th className="p-3">Ad</th><th>Email</th><th>Rol</th><th></th></tr></thead><tbody>{users.map(u => <tr key={u._id} className="border-t"><td className="p-3 font-bold">{u.name}</td><td>{u.email}</td><td><select className="rounded-xl border p-2" value={u.role} onChange={e=>role(u._id, e.target.value as UserRow['role'])}><option value="student">student</option><option value="teacher">teacher</option><option value="admin">admin</option></select></td><td><button className="btn bg-red-50 text-red-700" onClick={()=>del(u._id)}>Sil</button></td></tr>)}</tbody></table></div></main>;
}
