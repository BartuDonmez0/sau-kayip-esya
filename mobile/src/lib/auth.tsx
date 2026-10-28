import * as SecureStore from 'expo-secure-store';
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { api, setToken, User } from './api';
import { unregisterPush } from './push';

const KEY = 'token';

// SecureStore web'de yok; tarayıcı önizlemesinde localStorage kullanılır.
const store = Platform.OS === 'web'
  ? {
      get: async () => localStorage.getItem(KEY),
      set: async (v: string) => localStorage.setItem(KEY, v),
      del: async () => localStorage.removeItem(KEY),
    }
  : {
      get: () => SecureStore.getItemAsync(KEY),
      set: (v: string) => SecureStore.setItemAsync(KEY, v),
      del: () => SecureStore.deleteItemAsync(KEY),
    };

type AuthState = {
  user: User | null;
  loading: boolean;
  signIn: (token: string, user: User) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const saved = await store.get();
      if (saved) {
        setToken(saved);
        try {
          setUser(await api.me());
        } catch {
          setToken(null);
          await store.del();
        }
      }
      setLoading(false);
    })();
  }, []);

  const signIn = async (token: string, u: User) => {
    setToken(token);
    await store.set(token);
    setUser(u);
  };

  const signOut = async () => {
    await unregisterPush();
    setToken(null);
    await store.del();
    setUser(null);
  };

  return <AuthContext.Provider value={{ user, loading, signIn, signOut }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth AuthProvider içinde kullanılmalı');
  return ctx;
}
