import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('spd_token');
    if (!token) {
      setLoading(false);
      return;
    }

    api
      .get('/auth/me')
      .then((res) => setUser(res?.user ?? null))
      .catch(() => {
        localStorage.removeItem('spd_token');
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const onUnauthorized = () => {
      localStorage.removeItem('spd_token');
      setUser(null);
    };
    window.addEventListener('spd:unauthorized', onUnauthorized);
    return () => window.removeEventListener('spd:unauthorized', onUnauthorized);
  }, []);

  async function login(email, password) {
    const data = await api.post('/auth/login', { email, password });
    localStorage.setItem('spd_token', data.token);
    setUser(data.user);
    return data.user;
  }

  function logout() {
    if (localStorage.getItem('spd_token')) {
      api.post('/auth/logout', {}).catch(() => {});
    }
    localStorage.removeItem('spd_token');
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, setUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
