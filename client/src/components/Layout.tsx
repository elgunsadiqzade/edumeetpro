import { Link, Outlet, useNavigate } from 'react-router-dom';
import { GraduationCap, LogOut } from 'lucide-react';
import { useAuth } from '../store/auth';

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  return <div className="min-h-screen">
    <nav className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
        <Link to="/" className="flex items-center gap-2 font-black text-brand-900"><GraduationCap className="text-brand-600"/> EduMeet Pro</Link>
        <div className="flex items-center gap-2 text-sm">
          <Link className="btn-soft" to="/dashboard">Dashboard</Link>
          {user?.role === 'admin' && <Link className="btn-soft" to="/admin">Admin</Link>}
          {user ? <button className="btn-soft" onClick={() => { logout(); navigate('/'); }}><LogOut size={16}/> Çıxış</button> : <Link className="btn-primary" to="/login">Giriş</Link>}
        </div>
      </div>
    </nav>
    <Outlet />
  </div>;
}
