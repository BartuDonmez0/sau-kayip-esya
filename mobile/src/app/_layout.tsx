import { Fraunces_600SemiBold, Fraunces_600SemiBold_Italic, Fraunces_700Bold } from '@expo-google-fonts/fraunces';
import {
  SpaceGrotesk_400Regular, SpaceGrotesk_500Medium, SpaceGrotesk_700Bold,
} from '@expo-google-fonts/space-grotesk';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { ReactNode, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { AuthProvider, useAuth } from '@/lib/auth';
import { LiveProvider } from '@/lib/live';
import { colors, fonts, PHONE } from '@/lib/constants';

// Kök görünümün (klavye açılırken, ekran geçişlerinde görünen zemin) rengi kâğıt olsun.
SystemUI.setBackgroundColorAsync(colors.paper);

/**
 * Uygulama telefon için tasarlandı. Web'de geniş ekranda (jüri sunumu, dizüstü) ortalanmış bir
 * telefon çerçevesinde açılır; telefon tarayıcısında çerçevesiz tam ekran.
 */
function PhoneFrame({ children }: { children: ReactNode }) {
  const { width, height } = useWindowDimensions();
  if (Platform.OS !== 'web' || width < PHONE.width + 80) return <>{children}</>;
  const frameH = Math.min(PHONE.height, height - 64);
  return (
    <View style={{ flex: 1, backgroundColor: colors.backdrop, alignItems: 'center', justifyContent: 'center', gap: 14 }}>
      <View style={{
        width: PHONE.width, height: frameH, borderRadius: 44, borderWidth: 10, borderColor: '#0B0A08',
        overflow: 'hidden', backgroundColor: colors.paper,
        shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 40, shadowOffset: { width: 0, height: 20 },
      }}>
        {/* Gerçek telefondaki gibi üstte durum çubuğu, altta ev çizgisi payı: ekranlar bunlara göre yerleşir. */}
        <SafeAreaInsetsContext.Provider value={FRAME_INSETS}>{children}</SafeAreaInsetsContext.Provider>
        <FakeStatusBar />
        <View pointerEvents="none" style={{ position: 'absolute', bottom: 8, alignSelf: 'center', width: 120, height: 5, borderRadius: 3, backgroundColor: colors.ink }} />
      </View>
      <Text style={{ fontFamily: fonts.bold, fontSize: 11, letterSpacing: 2, color: '#8C8576' }}>
        SAÜ KAYIP EŞYA · MOBİL ÖNİZLEME
      </Text>
    </View>
  );
}

const FRAME_INSETS = { top: 44, bottom: 22, left: 0, right: 0 };

function FakeStatusBar() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return (
    <View pointerEvents="none" style={{
      position: 'absolute', top: 0, left: 0, right: 0, height: FRAME_INSETS.top, paddingHorizontal: 28,
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    }}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: colors.ink }}>{hhmm}</Text>
      <View style={{ width: 96, height: 26, borderRadius: 13, backgroundColor: '#0B0A08' }} />
      <View style={{ flexDirection: 'row', gap: 4, alignItems: 'flex-end' }}>
        {[5, 8, 11].map((h) => <View key={h} style={{ width: 3, height: h, backgroundColor: colors.ink }} />)}
        <View style={{ width: 22, height: 11, borderWidth: 1.5, borderColor: colors.ink, borderRadius: 3, marginLeft: 4, padding: 1 }}>
          <View style={{ flex: 1, width: '70%', backgroundColor: colors.ink }} />
        </View>
      </View>
    </View>
  );
}

function RootStack() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.paper }}>
        <ActivityIndicator color={colors.ink} />
      </View>
    );
  }
  return (
    <Stack screenOptions={{
      headerTintColor: colors.ink,
      headerBackTitle: 'Geri',
      headerShadowVisible: false,
      headerStyle: { backgroundColor: colors.paper },
      headerTitleStyle: { fontFamily: fonts.bold, fontSize: 16 },
      contentStyle: { backgroundColor: colors.paper },
    }}>
      <Stack.Protected guard={!!user}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="item/[id]" options={{ title: 'İlan Detayı' }} />
        <Stack.Screen name="match/[id]" options={{ title: 'Eşleşme' }} />
        <Stack.Screen name="chat/[id]" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={!user}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="register" options={{ title: 'Kayıt Ol' }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const [loaded] = useFonts({
    Fraunces_600SemiBold, Fraunces_600SemiBold_Italic, Fraunces_700Bold,
    SpaceGrotesk_400Regular, SpaceGrotesk_500Medium, SpaceGrotesk_700Bold,
  });
  if (!loaded) return <View style={{ flex: 1, backgroundColor: colors.paper }} />;
  return (
    <PhoneFrame>
      <AuthProvider>
        <StatusBar style="dark" />
        <LiveProvider>
          <RootStack />
        </LiveProvider>
      </AuthProvider>
    </PhoneFrame>
  );
}
