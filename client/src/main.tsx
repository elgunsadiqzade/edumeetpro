import React, { useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import './index.css';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Landing } from './pages/Landing';
import { Auth } from './pages/Auth';
import { Dashboard } from './pages/Dashboard';
import { MeetingRoom } from './features/meeting/MeetingRoom';
import { AdminPanel } from './features/admin/AdminPanel';
import { useAuth } from './store/auth';

function App() {
  const loadMe = useAuth(s => s.loadMe);
  useEffect(() => { loadMe(); }, [loadMe]);
  return <BrowserRouter><Routes><Route element={<Layout />}><Route path="/" element={<Landing/>}/><Route path="/login" element={<Auth mode="login"/>}/><Route path="/register" element={<Auth mode="register"/>}/><Route path="/dashboard" element={<ProtectedRoute><Dashboard/></ProtectedRoute>}/><Route path="/meeting/:code" element={<ProtectedRoute><MeetingRoom/></ProtectedRoute>}/><Route path="/admin" element={<ProtectedRoute roles={['admin']}><AdminPanel/></ProtectedRoute>}/></Route></Routes></BrowserRouter>;
}

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
