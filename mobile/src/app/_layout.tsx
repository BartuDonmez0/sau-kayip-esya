import { Fraunces_700Bold } from '@expo-google-fonts/fraunces';
import {
  HankenGrotesk_400Regular, HankenGrotesk_500Medium, HankenGrotesk_600SemiBold, HankenGrotesk_700Bold,
} from '@expo-google-fonts/hanken-grotesk';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ReactNode, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { AuthProvider, useAuth } from '@/lib/auth';
import { LiveProvider } from '@/lib/live';
import { fonts, PHONE } from '@/lib/constants';
import { ThemeProvider, useTheme } from '@/lib/theme';

/**
 * Uygulama telefon için tasarlandı. Web'de geniş ekranda (jüri sunumu, dizüstü) ortalanmış bir
 * telefon çerçevesinde açılır; telefon tarayıcısında çerçevesiz tam ekran.
 */
function PhoneFrame({ children }: { children: ReactNode }) {
  const { width, height } = useWindowDimensions();
  const { t } = useTheme();
  if (Platform.OS !== 'web' || width < PHONE.width + 80) return <>{children}</>;
  const frameH = Math.min(PHONE.height, height - 64);
  return (
    <View style={{ flex: 1, backgroundColor: t.backdrop, alignItems: 'center', justifyContent: 'center', gap: 14 }}>
      <View style={{
        width: PHONE.width, height: frameH, borderRadius: 46, borderWidth: 8, borderColor: '#0C0C0C',
        overflow: 'hidden', backgroundColor: t.bg,
        shadowColor: '#0A1428', shadowOpacity: 0.35, shadowRadius: 40, shadowOffset: { width: 0, height: 20 },
      }}>
        {/* Gerçek telefondaki gibi üstte durum çubuğu, altta ev çizgisi payı: ekranlar bunlara göre yerleşir. */}
        <SafeAreaInsetsContext.Provider value={FRAME_INSETS}>{children}</SafeAreaInsetsContext.Provider>
        <FakeStatusBar />
        <View pointerEvents="none" style={{ position: 'absolute', bottom: 6, alignSelf: 'center', width: 134, height: 5, borderRadius: 3, backgroundColor: t.ink, opacity: 0.85 }} />
      </View>
      <Text style={{ fontFamily: fonts.semi, fontSize: 11, letterSpacing: 2, color: '#8C8576' }}>
        SAÜ KAYIP EŞYA · MOBİL ÖNİZLEME
      </Text>
    </View>
  );
}

const FRAME_INSETS = { top: 40, bottom: 18, left: 0, right: 0 };

function FakeStatusBar() {
  const { t } = useTheme();
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return (
    <View pointerEvents="none" style={{
      position: 'absolute', top: 0, left: 0, right: 0, height: FRAME_INSETS.top, paddingHorizontal: 26,
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    }}>
      <Text style={{ fontFamily: fonts.semi, fontSize: 14, color: t.ink }}>{hhmm}</Text>
      <View style={{ width: 90, height: 24, borderRadius: 12, backgroundColor: '#0C0C0C' }} />
      <View style={{ flexDirection: 'row', gap: 2, alignItems: 'flex-end' }}>
        {[4, 6, 8, 11].map((h) => <View key={h} style={{ width: 3, height: h, backgroundColor: t.ink }} />)}
        <View style={{ width: 22, height: 11, borderWidth: 1.5, borderColor: t.ink, borderRadius: 3, marginLeft: 3, padding: 1 }}>
          <View style={{ flex: 1, width: '75%', backgroundColor: t.ink, borderRadius: 1 }} />
        </View>
      </View>
    </View>
  );
}

function RootStack() {
  const { user, loading } = useAuth();
  const { t, dark } = useTheme();
  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.bg }}>
        <ActivityIndicator color={t.ink} />
      </View>
    );
  }
  return (
    <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      {/* Başlıkları ekranlar kendisi çizer (geri oku + başlık); yerel başlık çubuğu kapalı. */}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.bg } }}>
        {/* Yönetici yalnız paneli görür; ilan verme ve sohbet ekranları kullanıcıya özel. */}
        <Stack.Protected guard={!!user && !user.is_admin}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="kaybettim" />
          <Stack.Screen name="buldum" />
          <Stack.Screen name="item/[id]" />
          <Stack.Screen name="match/[id]" />
          <Stack.Screen name="chat/[id]" />
        </Stack.Protected>
        <Stack.Protected guard={!!user?.is_admin}>
          <Stack.Screen name="admin" />
          <Stack.Screen name="admin-match/[id]" />
          <Stack.Screen name="admin-user/[id]" />
        </Stack.Protected>
        <Stack.Protected guard={!!user}>
          <Stack.Screen name="ayarlar" />
        </Stack.Protected>
        <Stack.Protected guard={!user}>
          <Stack.Screen name="login" />
          <Stack.Screen name="register" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [loaded] = useFonts({
    Fraunces_700Bold,
    HankenGrotesk_400Regular, HankenGrotesk_500Medium, HankenGrotesk_600SemiBold, HankenGrotesk_700Bold,
  });
  return (
    <ThemeProvider>
      {loaded ? (
        <PhoneFrame>
          <AuthProvider>
            <LiveProvider>
              <RootStack />
            </LiveProvider>
          </AuthProvider>
        </PhoneFrame>
      ) : <View style={{ flex: 1, backgroundColor: '#F5F1E8' }} />}
    </ThemeProvider>
  );
}
