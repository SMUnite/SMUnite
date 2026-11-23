import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../api/axios';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      const stored = localStorage.getItem('smunite_user') || sessionStorage.getItem('smunite_user');
      return stored ? JSON.parse(stored) : null;
    } catch {
      localStorage.removeItem('smunite_user');
      sessionStorage.removeItem('smunite_user');
      return null;
    }
  });

  // keep backend warm — ping every 4 minutes while logged in
  useEffect(() => {
    if (!user) return;
    const ping = () => api.get('/health').catch(() => {});
    ping(); // ping immediately on login
    const id = setInterval(ping, 4 * 60 * 1000);
    return () => clearInterval(id);
  }, [user]);

  const login = async (email, password, remember = false) => {
    const { data } = await api.post('/auth/login', { email, password });
    if (remember) {
      localStorage.setItem('smunite_user', JSON.stringify(data));
    } else {
      sessionStorage.setItem('smunite_user', JSON.stringify(data));
    }
    setUser(data);
    // Wake up Supabase in the background — do not await, never block or surface errors
    api.get('/ping-supabase').catch(() => {});
    return data;
  };

  const logout = () => {
    localStorage.removeItem('smunite_user');
    sessionStorage.removeItem('smunite_user');
    try { sessionStorage.removeItem('smunite_nixie_played'); } catch { /* ignore */ }
    try { sessionStorage.removeItem('smunite_globalmap_visited'); } catch { /* ignore */ }
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
