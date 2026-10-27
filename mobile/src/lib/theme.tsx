import * as SecureStore from 'expo-secure-store';
import * as SystemUI from 'expo-system-ui';
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';

/** Sakin açık yüzeyler; kayıp turuncu, bulunan yeşil ve yönlendirmeler lacivert. */
const light = {
  bg: '#F5F6F8',
  card: '#FFFFFF',
  ink: '#1C2938',
  soft: '#566476',
  rule: '#DCE3EB',
  placeholder: '#687485',
  lost: '#C44525',
  lostInk: '#A8381D',
  lostSoft: '#FFF0E9',
  found: '#1B7250',
  foundInk: '#176444',
  foundSoft: '#E8F4ED',
  amber: '#9A6A12',
  danger: '#A61B1B',
  yellow: '#F4B400',
  accent: '#244D79', // aktif sekme, seçili filtre, bağlantı
  accentSoft: '#E8EFF8',
  onAccent: '#FFFFFF',
  onSolid: '#FFFFFF',
  seal: '#0E1A2F', // gizli bilgi kutusu
  sealRule: '#4A5878',
  onSeal: '#F3F1EA',
  tabBg: '#FFFFFF',
  chatBg: '#EDF1F5', // balonları ayıran sakin sohbet zemini
  mine: '#D7EEDD', // kendi mesaj balonun
  ticketBorder: '#DCE3EB',
  trackOff: '#CBD1DD',
  backdrop: '#DCE3EA', // web'de telefon çerçevesinin dışı
};

export type Palette = typeof light;

const dark: Palette = {
  bg: '#0C1424',
  card: '#131D33',
  ink: '#EEF0F4',
  soft: '#9AA6BD',
  rule: '#26324D',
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
  accent: '#A9C8FF',
  accentSoft: '#213454',
  onAccent: '#12213A',
  onSolid: '#FFFFFF',
  seal: '#1B2A4A',
  sealRule: '#4A5878',
  onSeal: '#F3F1EA',
  tabBg: '#131D33',
  chatBg: '#0A1120',
  mine: '#1D4434',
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
