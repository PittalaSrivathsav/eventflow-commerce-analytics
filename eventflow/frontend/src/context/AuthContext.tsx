import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, clearToken, getToken, setToken } from '@/services/api';
import { User } from '@/types';

export interface SavedAccount {
  user: User;
  token: string;
}

const SAVED_ACCOUNTS_KEY = 'eventflow_saved_accounts';

function loadSavedAccounts(): SavedAccount[] {
  try {
    const raw = localStorage.getItem(SAVED_ACCOUNTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistSavedAccounts(accounts: SavedAccount[]) {
  localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(accounts));
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  savedAccounts: SavedAccount[];
  login: (email: string, password: string, remember?: boolean) => Promise<void>;
  googleLogin: (payload: { credential?: string; access_token?: string }) => Promise<void>;
  register: (fullName: string, email: string, password: string) => Promise<void>;
  switchAccount: (userId: string) => Promise<void>;
  removeSavedAccount: (userId: string) => void;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [savedAccounts, setSavedAccounts] = useState<SavedAccount[]>(() => loadSavedAccounts());

  const upsertSavedAccount = useCallback((u: User, token: string) => {
    setSavedAccounts((prev) => {
      const next = [{ user: u, token }, ...prev.filter((a) => a.user.user_id !== u.user_id)].slice(0, 5);
      persistSavedAccounts(next);
      return next;
    });
  }, []);

  const removeSavedAccount = useCallback((userId: string) => {
    setSavedAccounts((prev) => {
      const next = prev.filter((a) => a.user.user_id !== userId);
      persistSavedAccounts(next);
      return next;
    });
  }, []);

  const refreshUser = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const data = await apiRequest<{ user: User }>('/auth/me');
      setUser(data.user);
      upsertSavedAccount(data.user, token);
    } catch {
      clearToken();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [upsertSavedAccount]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (email: string, password: string, remember = true) => {
    const data = await apiRequest<{ token: string; user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setToken(data.token, remember);
    setUser(data.user);
    upsertSavedAccount(data.user, data.token);
  };

  const googleLogin = async (payload: { credential?: string; access_token?: string }) => {
    const data = await apiRequest<{ token: string; user: User }>('/auth/google', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setToken(data.token, true);
    setUser(data.user);
    upsertSavedAccount(data.user, data.token);
  };

  const register = async (fullName: string, email: string, password: string) => {
    const data = await apiRequest<{ token: string; user: User }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ full_name: fullName, email, password }),
    });
    setToken(data.token, true);
    setUser(data.user);
    upsertSavedAccount(data.user, data.token);
  };

  const switchAccount = async (userId: string) => {
    const target = savedAccounts.find((a) => a.user.user_id === userId);
    if (!target) return;
    setToken(target.token, true);
    try {
      const data = await apiRequest<{ user: User }>('/auth/me');
      setUser(data.user);
      upsertSavedAccount(data.user, target.token);
      window.location.href = '/dashboard';
    } catch {
      removeSavedAccount(userId);
      clearToken();
      setUser(null);
      window.location.href = '/login';
    }
  };

  const logout = () => {
    const token = getToken();
    if (token) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    if (user?.user_id) {
      removeSavedAccount(user.user_id);
    }
    clearToken();
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        savedAccounts,
        login,
        googleLogin,
        register,
        switchAccount,
        removeSavedAccount,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
