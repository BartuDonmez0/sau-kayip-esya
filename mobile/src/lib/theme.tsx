import * as SecureStore from 'expo-secure-store';
import * as SystemUI from 'expo-system-ui';
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';

/** Sıcak yüzeyler ve WhatsApp tarzı yeşil sohbet vurguları. */
const light = {
  bg: '#F5F1E8',
  card: '#FFFDF8',
  ink: '#15130F',
  soft: '#57514A',
  rule: '#D3CAB6',
  placeholder: '#726B60',
  lost: '#C44525',
  lostInk: '#A8381D',
  lostSoft: '#FFF0E9',
  found: '#1B7250',
  foundInk: '#176444',
  foundSoft: '#E8F4ED',
  amber: '#9A6A12',
  danger: '#A61B1B',
  yellow: '#F4B400',
  accent: '#167049', // aktif sekme, seçili filtre, bağlantı
  accentSoft: '#D9ECDF',
  onAccent: '#FFFFFF',
  onSolid: '#FFFFFF',
  seal: '#0E1A2F', // gizli bilgi kutusu
  sealRule: '#4A5878',
  onSeal: '#F3F1EA',
  tabBg: '#F5F1E8',
  chatHeader: '#075E54',
  chatHeaderInk: '#FFFFFF',
  chatHeaderSoft: '#D4E8E1',
  chatBg: '#EDE6D6', // balonları ayıran sakin sohbet zemini
  mine: '#D9FDD3', // kendi mesaj balonun
  ticketBorder: '#D3CAB6',
  trackOff: '#CBD1DD',
  backdrop: '#1E1B16', // web'de telefon çerçevesinin dışı
};

export type Palette = typeof light;

const dark: Palette = {
  bg: '#111B21',
  card: '#202C33',
  ink: '#E9EDEF',
  soft: '#AEBAC1',
  rule: '#34434B',
  placeholder: '#A1AEC2',
  lost: '#B94726',
  lostInk: '#F08A66',
  lostSoft: '#3A2220',
  found: '#227B55',
  foundInk: '#4CC38A',
  foundSoft: '#17332A',
  amber: '#E0A93B',
  danger: '#FF8A8A',
  yellow: '#F4B400',
  accent: '#8BD5B0',
  accentSoft: '#173B30',
  onAccent: '#112B20',
  onSolid: '#FFFFFF',
  seal: '#1B2A4A',
  sealRule: '#4A5878',
  onSeal: '#F3F1EA',
  tabBg: '#202C33',
  chatHeader: '#202C33',
  chatHeaderInk: '#E9EDEF',
  chatHeaderSoft: '#AEBAC1',
  chatBg: '#0B141A',
  mine: '#005C4B',
  ticketBorder: '#EEF0F4',
  trackOff: '#2A3A5E',
  backdrop: '#05080F',
};

// SecureStore web'de yok; tarayıcıda localStorage.
const prefs = Platform.OS === 'web'
  ? { get: async (k: string) => localStorage.getItem(k), set: async (k: string, v: string) => localStorage.setItem(k, v) }
  : { get: (k: string) => SecureStore.getItemAsync(k), set: (k: string, v: string) => SecureStore.setItemAsync(k, v) };

type ThemeState = {
  t: Palette;
  dark: boolean;
  setDark: (v: boolean) => void;
  /** Sohbet sekmesindeki okunmamış rozeti. */
  notify: boolean;
  setNotify: (v: boolean) => void;
};

const ThemeContext = createContext<ThemeState | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [isDark, setIsDark] = useState(false);
  const [notify, setNotifyState] = useState(true);

  useEffect(() => {
    prefs.get('theme').then((v) => setIsDark(v === 'dark')).catch(() => {});
    prefs.get('notify').then((v) => setNotifyState(v !== 'off')).catch(() => {});
  }, []);

  const t = isDark ? dark : light;
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(t.bg);
  }, [t.bg]);

  const setDark = (v: boolean) => {
    setIsDark(v);
    prefs.set('theme', v ? 'dark' : 'light').catch(() => {});
  };
  const setNotify = (v: boolean) => {
    setNotifyState(v);
    prefs.set('notify', v ? 'on' : 'off').catch(() => {});
  };

  return <ThemeContext.Provider value={{ t, dark: isDark, setDark, notify, setNotify }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme ThemeProvider içinde kullanılmalı');
  return ctx;
}

/** Eşleşme yüzdesinin rengi: %90+ yeşil, %70+ kehribar. */
export const scoreColor = (t: Palette, percent: number) =>
  percent >= 90 ? t.foundInk : percent >= 70 ? t.amber : t.soft;
