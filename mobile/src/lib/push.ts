import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { api } from './api';

/**
 * Bildirimler iki yoldan gelir:
 * - Web: uygulama sekmesi arka plandayken canlı kanal olayından tarayıcı bildirimi (`showWebNotification`).
 * - iOS/Android derlemesi: Expo push token'ı backend'e kaydedilir, uygulama kapalıyken sunucu push gönderir.
 *   Expo Go (SDK 53+) uzaktan push desteklemez; EAS geliştirme derlemesi gerekir. Token alınamazsa sessizce geçilir.
 * Push metninde mesaj içeriği yoktur (backend/app/notifications.py).
 */

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

export function webNotificationsSupported() {
  return Platform.OS === 'web' && typeof window !== 'undefined' && 'Notification' in window;
}

/** Ayarlar'daki "Bildirimler" açılınca çağrılır (tarayıcı izni kullanıcı etkileşimiyle istenmeli). */
export async function enableNotifications(): Promise<boolean> {
  if (Platform.OS === 'web') {
    if (!webNotificationsSupported()) return false;
    if (Notification.permission === 'granted') return true;
    return (await Notification.requestPermission()) === 'granted';
  }
  return (await registerPush()) !== null;
}

/** Native: izin iste, Expo push token'ını al ve backend'e kaydet. */
export async function registerPush(): Promise<string | null> {
  if (Platform.OS === 'web' || !Device.isDevice) return null;
  try {
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return null;
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        // eslint-disable-next-line import/namespace -- enum yeniden dışa aktarılıyor, tsc doğruluyor
        name: 'Eşleşme ve mesajlar', importance: Notifications.AndroidImportance.HIGH,
      });
    }
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const { data } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    await api.setPushToken(data);
    return data;
  } catch {
    return null; // Expo Go ya da EAS projesi yok: canlı kanal ve uygulama içi bant çalışmaya devam eder
  }
}

/** Çıkışta cihaz token'ı silinir; bu cihaza başka hesabın bildirimi gitmesin. */
export async function unregisterPush() {
  if (Platform.OS === 'web') return;
  try {
    await api.setPushToken(null);
  } catch {
    // oturum zaten düşmüş olabilir
  }
}

/** Sekme arka plandaysa tarayıcı bildirimi; tıklayınca ilgili ekrana gider. */
export function showWebNotification(title: string, body: string, onClick: () => void) {
  if (!webNotificationsSupported() || Notification.permission !== 'granted' || !document.hidden) return;
  const n = new Notification(title, { body, icon: '/favicon.ico', tag: `${title}:${body}` });
  n.onclick = () => {
    window.focus();
    onClick();
    n.close();
  };
}
