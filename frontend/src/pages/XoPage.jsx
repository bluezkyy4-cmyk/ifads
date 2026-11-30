import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ScenarioProvider } from '../context/ScenarioContext';
import api from '../utils/api';
import GunlineMobilePage from './GunlineMobilePage';

export default function XoPage() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [mapping, setMapping] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    api.get('/xo/me')
      .then(({ data }) => {
        if (!cancelled) setMapping(data?.mapping || null);
      })
      .catch((err) => {
        if (!cancelled) setError(err.response?.data?.error || 'โหลด XO mapping ไม่สำเร็จ');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  if (loading) {
    return <div className="grid min-h-dvh place-items-center bg-fdc-black text-body font-bold text-lime-200">LOADING XO</div>;
  }

  if (!mapping?.scenarioId) {
    return (
      <main className="grid min-h-dvh place-items-center bg-fdc-black p-4 text-fdc-yellow-text">
        <div className="w-full max-w-md border border-red-500/60 bg-fdc-dark p-5 text-center">
          <h1 className="text-h3 font-bold text-red-200">XO MAPPING REQUIRED</h1>
          <p className="mt-3 text-body text-fdc-muted">{error || 'ยังไม่ได้กำหนด Scenario และ Firing Unit ให้ XO'}</p>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-5 min-h-12 w-full border border-fdc-border px-4 text-button font-bold text-fdc-yellow-text active:bg-fdc-olive/30"
          >
            ออกจากระบบ
          </button>
        </div>
      </main>
    );
  }

  return (
    <ScenarioProvider scenarioId={mapping.scenarioId}>
      <GunlineMobilePage operator="xo" initialMapping={mapping} />
    </ScenarioProvider>
  );
}
