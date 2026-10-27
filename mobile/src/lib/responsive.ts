import { useWindowDimensions } from 'react-native';

/**
 * Ekran boyutuna göre düzen. Bootstrap'teki kırılım mantığı, RN için:
 *   sm  < 360   küçük telefon (iPhone SE, eski Android)
 *   md  < 600   normal telefon (tasarımın temeli)
 *   lg  ≥ 600   tablet, yatay telefon, tarayıcı
 * İçerik genişliği `maxWidth` ile sınırlanıp ortalanır; yazılar küçük ekranda biraz küçülür.
 */
export type Breakpoint = 'sm' | 'md' | 'lg';

export const BASE_WIDTH = 390;
export const CONTENT_MAX = 520;

export function useLayout() {
  const { width, height } = useWindowDimensions();
  const bp: Breakpoint = width < 360 ? 'sm' : width < 600 ? 'md' : 'lg';
  // Yazı ölçeği: 320 px'te ~0.88, 390 px ve üstünde 1. Büyütme yok; geniş ekranda içerik ortalanır.
  const scale = Math.max(0.86, Math.min(1, width / BASE_WIDTH));
  return {
    width,
    height,
    bp,
    compact: bp === 'sm' || height < 700,
    gutter: bp === 'sm' ? 16 : 20,
    fs: (size: number) => Math.round(size * scale),
  };
}
