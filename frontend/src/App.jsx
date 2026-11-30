import React, { useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import LoginPage from './pages/LoginPage';
import ScenarioListPage from './pages/ScenarioListPage';
import ScenarioPage from './pages/ScenarioPage';
import AdminPage from './pages/AdminPage';
import GunlineMobilePage from './pages/GunlineMobilePage';
import ObserverPage from './pages/ObserverPage';
import XoPage from './pages/XoPage';
import CommanderEntityPage from './pages/CommanderEntityPage';
import CffRequestAlertOverlay from './components/common/CffRequestAlertOverlay';
import { CffAlertSurfaceProvider } from './context/CffAlertSurfaceContext';
import { installAlertAudioUnlock } from './utils/alertSound';

function AlertSoundBootstrap() {
  useEffect(() => installAlertAudioUnlock(), []);
  return null;
}

function roleHomePath(role) {
  if (role === 'GUN') return '/gunline';
  if (role === 'OBSERVER') return '/observer';
  if (role === 'XO') return '/xo';
  if (role === 'COMMANDER') return '/commander';
  return '/';
}

function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="flex items-center justify-center h-screen text-fdc-lime">กำลังโหลด...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to={roleHomePath(user.role)} replace />;
  return children;
}

function RoleHome() {
  const { user } = useAuth();
  if (user?.role === 'GUN') return <Navigate to="/gunline" replace />;
  if (user?.role === 'OBSERVER') return <Navigate to="/observer" replace />;
  if (user?.role === 'XO') return <Navigate to="/xo" replace />;
  if (user?.role === 'COMMANDER') return <Navigate to="/commander" replace />;
  return <ScenarioListPage />;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={<ProtectedRoute><RoleHome /></ProtectedRoute>} />
      <Route path="/gunline" element={<ProtectedRoute roles={['GUN']}><GunlineMobilePage /></ProtectedRoute>} />
      <Route path="/observer" element={<ProtectedRoute roles={['OBSERVER']}><ObserverPage /></ProtectedRoute>} />
      <Route path="/xo" element={<ProtectedRoute roles={['XO']}><XoPage /></ProtectedRoute>} />
      <Route path="/commander" element={<ProtectedRoute roles={['COMMANDER']}><ScenarioListPage /></ProtectedRoute>} />
      <Route path="/commander/scenario/:id/entity" element={<ProtectedRoute roles={['COMMANDER']}><CommanderEntityPage /></ProtectedRoute>} />
      <Route path="/scenario/:id" element={<ProtectedRoute roles={['ADMIN', 'FDO', 'COMPUTER', 'HCO']}><ScenarioPage /></ProtectedRoute>} />
      <Route path="/admin" element={<ProtectedRoute roles={['ADMIN']}><AdminPage /></ProtectedRoute>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <CffAlertSurfaceProvider>
        <AlertSoundBootstrap />
        <Toaster position="top-right" toastOptions={{
          style: { background: '#1f2a12', color: 'var(--fdc-yellow-text)', border: '1px solid #4a5e3a', fontFamily: 'var(--font-family-body)' },
        }} />
        <CffRequestAlertOverlay />
        <AppRoutes />
      </CffAlertSurfaceProvider>
    </AuthProvider>
  );
}
