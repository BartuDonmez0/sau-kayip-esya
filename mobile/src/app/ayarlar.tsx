import { Text, View } from 'react-native';

import { ChevronIcon } from '@/components/icons';
import { Eyebrow, Header, Row, Rows, Screen, Toggle, useStyles } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { fonts, space } from '@/lib/constants';
import { confirmAction, notify } from '@/lib/notify';
import { enableNotifications } from '@/lib/push';
import { useTheme } from '@/lib/theme';

const PRIVACY = 'Herkese açık ilan listesi yok: yalnız kendi ilanlarını ve sistemin önerdiği eşleşmeleri görürsün. '
  + 'Gizli bilgiler (isim, doğum tarihi, numara, ayırt edici ayrıntılar) yalnız eşleştirmede kullanılır. Fotoğraf ve iletişim bilgisi, '
  + 'bulan kişi sahipliği onayladıktan sonra açılır. Fotoğrafların konum (EXIF/GPS) bilgisi silinir.';

const HELP = 'Kaybettin mi? Ana sayfada Kaybettim → formu doldur, gizli bilgi kısmına yalnız senin bilebileceğin ayrıntıları yaz. '
  + 'Buldun mu? Buldum → fotoğraf çek, alanlar kendiliğinden dolar. Sistem iki ilanı arkada karşılaştırır; '
  + 'eşleşme bulunca iki tarafa anonim sohbet açılır. İki taraf da eşleşmeyi onaylayınca iletişim bilgileri açılır.';

export default function Settings() {
  const { user, signOut } = useAuth();
  const { t, dark, setDark, notify: notifyOn, setNotify } = useTheme();
  const st = useStyles();
  const initials = (user?.full_name ?? '').split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toLocaleUpperCase('tr')).join('');
  const chev = (value?: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      {value ? <Text style={{ fontFamily: fonts.body, fontSize: 14, color: t.soft }}>{value}</Text> : null}
      <ChevronIcon color={t.soft} />
    </View>
  );

  return (
    <Screen header={<Header title="Ayarlar" back />} gap={22}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: 4, paddingBottom: 6 }}>
        <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: fonts.semi, fontSize: 20, color: t.onAccent }}>{initials}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={[st.title, { fontSize: 19 }]}>{user?.full_name}</Text>
          <Text numberOfLines={1} style={st.muted}>{user?.email}</Text>
        </View>
      </View>

      <View style={{ gap: space.sm }}>
        <Eyebrow>Tercihler</Eyebrow>
        <Rows>
          <Row label="Bildirimler" onPress={async () => {
            const next = !notifyOn;
            setNotify(next);
            // Açılırken cihaz/tarayıcı izni istenir; reddedilirse uygulama içi bant ve rozet yine çalışır.
            if (next && !(await enableNotifications())) {
              notify('Bildirim izni verilmedi', 'Uygulama açıkken üstte bildirim bandı ve rozet görünmeye devam eder.');
            }
          }} right={<Toggle on={notifyOn} />} />
          <Row label="Dil" right={chev('Türkçe')} />
          <Row label="Koyu tema" onPress={() => setDark(!dark)} right={<Toggle on={dark} />} last />
        </Rows>
      </View>

      <View style={{ gap: space.sm }}>
        <Eyebrow>Hakkında</Eyebrow>
        <Rows>
          <Row label="Gizlilik bilgisi" onPress={() => notify('Gizlilik', PRIVACY)} right={chev()} />
          <Row label="Yardım / SSS" onPress={() => notify('Nasıl çalışır?', HELP)} right={chev()} last />
        </Rows>
      </View>

      <Row label="Çıkış yap" color={t.danger} last
        onPress={() => confirmAction('Çıkış yap', 'Hesabından çıkış yapılacak.', 'Çıkış yap', signOut)} />
    </Screen>
  );
}
