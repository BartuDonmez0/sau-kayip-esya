import * as SecureStore from 'expo-secure-store';
import * as SystemUI from 'expo-system-ui';
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';

/** Açık tema: krem zemin, beyaz kart, ince çizgi. Kayıp turuncu-kırmızı, bulunan yeşil, lacivert marka. */
const light = {
  bg: '#F5F1E8',
  card: '#FFFDF8',
  ink: '#15130F',
  soft: '#57514A', // zemin üstünde ~7:1 kontrast
  rule: '#D3CAB6',
  placeholder: '#A39C8E',
  lost: '#D8431A',
  lostInk: '#B8380F',
  lostSoft: '#F9DFD2',
  found: '#167049',
  foundInk: '#167049',
  foundSoft: '#D9ECDF',
  amber: '#9A6A12',
  danger: '#A61B1B',
  yellow: '#F4B400',
  accent: '#12306B', // aktif sekme, seçili filtre, bağlantı
  onAccent: '#FFFFFF',
  seal: '#0E1A2F', // gizli bilgi kutusu
  sealRule: '#4A5878',
  onSeal: '#F3F1EA',
  tabBg: '#F5F1E8',
  chatBg: '#EDE6D6', // sohbet zemini: kâğıttan bir ton koyu, balonlar öne çıkar
  mine: '#D7EEDD', // kendi mesaj balonun
  ticketBorder: '#15130F',
  trackOff: '#CBD1DD',
  backdrop: '#1E1B16', // web'de telefon çerçevesinin dışı
};

export type Palette = typeof light;

const dark: Palette = {
  bg: '#0C1424',
  card: '#131D33',
  ink: '#EEF0F4',
  soft: '#9AA6BD',
  rule: '#26324D',
  placeholder: '#5E6B85',
  lost: '#E8643A',
  lostInk: '#F08A66',
  lostSoft: '#3A2220',
  found: '#2FA56F',
  foundInk: '#4CC38A',
  foundSoft: '#17332A',
  amber: '#E0A93B',
  danger: '#FF8A8A',
  yellow: '#F4B400',
  accent: '#F4B400',
  onAccent: '#15130F',
  seal: '#1B2A4A',
  sealRule: '#4A5878',
  onSeal: '#F3F1EA',
  tabBg: '#0F1A31',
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
