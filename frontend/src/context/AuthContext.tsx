import React, { createContext, useContext, useState, useEffect } from 'react';
import { User } from '../types';
import { api } from '../services/api';

export interface RegisterPayload {
  email: string;
  full_name: string;
  role: string;
  department?: string;
  password: string;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  login: (email: string, password: string, totpCode?: string) => Promise<void>;
  register: (data: RegisterPayload) => Promise<void>;
  logout: () => void;
  isLoading: boolean;
  switchDemoUser: (email: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(localStorage.getItem('examsentinel_token'));
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    const initAuth = async () => {
      if (token) {
        try {
          const u = await api.getCurrentUser();
          setUser(u);
        } catch {
          localStorage.removeItem('examsentinel_token');
          setToken(null);
          setUser(null);
        }
      }
      setIsLoading(false);
    };
    initAuth();
  }, []);

  const login = async (email: string, password: string, totpCode?: string) => {
    const res = await api.login(email, password, totpCode);
    localStorage.setItem('examsentinel_token', res.access_token);
    if (res.refresh_token) {
      localStorage.setItem('examsentinel_refresh_token', res.refresh_token);
    }
    setToken(res.access_token);
    setUser(res.user);
  };

  const register = async (data: RegisterPayload) => {
    await api.register(data);
    await login(data.email, data.password);
  };

  const switchDemoUser = async (email: string) => {
    await login(email, 'Sentinel@2026');
  };

  const logout = () => {
    const refreshToken = localStorage.getItem('examsentinel_refresh_token');
    if (token) {
      api.logout(refreshToken).catch(() => {});
    }
    localStorage.removeItem('examsentinel_token');
    localStorage.removeItem('examsentinel_refresh_token');
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, login, register, logout, isLoading, switchDemoUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
