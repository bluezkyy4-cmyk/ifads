import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../utils/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('fdc_token'));
  const [session, setSession] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('fdc_session') || 'null');
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  function clearLocalAuth(notice = '') {
    if (notice) sessionStorage.setItem('fdc_auth_notice', notice);
    localStorage.removeItem('fdc_token');
    localStorage.removeItem('fdc_session');
    delete api.defaults.headers.common['Authorization'];
    setToken(null);
    setUser(null);
    setSession(null);
  }

  useEffect(() => {
    const handleSessionInvalidated = (event) => {
      clearLocalAuth(event?.detail?.message || 'บัญชีนี้เข้าสู่ระบบจากอุปกรณ์อื่นแล้ว');
      setLoading(false);
    };
    window.addEventListener('fdc:session-invalidated', handleSessionInvalidated);
    return () => window.removeEventListener('fdc:session-invalidated', handleSessionInvalidated);
  }, []);

  useEffect(() => {
    if (token) {
      api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      api.get('/auth/me')
        .then(r => setUser(r.data.user))
        .catch(() => { logout(); })
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, [token]);

  function login(tokenVal, userData, sessionData = null) {
    localStorage.setItem('fdc_token', tokenVal);
    if (sessionData) localStorage.setItem('fdc_session', JSON.stringify(sessionData));
    else localStorage.removeItem('fdc_session');
    api.defaults.headers.common['Authorization'] = `Bearer ${tokenVal}`;
    setToken(tokenVal);
    setUser(userData);
    setSession(sessionData);
  }

  async function logout() {
    if (localStorage.getItem('fdc_token')) {
      await api.post('/auth/logout').catch(() => {});
    }
    clearLocalAuth();
  }

  return (
    <AuthContext.Provider value={{ user, token, session, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
