import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Text, TextInput, View } from 'react-native';

import {
  Button, caps, Chips, Eyebrow, Field, Header, Redacted, ScanLine, Screen, Sealed, sealInput, Step,
} from '@/components/ui';
import { api, Kind, UploadResult } from '@/lib/api';
import { CATEGORIES, COLORS, fonts, isoDaysAgo, LOCATIONS, space } from '@/lib/constants';
import { notify } from '@/lib/notify';
import { useTheme } from '@/lib/theme';

const DATE_OPTIONS = [
  { key: '0', label: 'Bugün' },
  { key: '1', label: 'Dün' },
  { key: '2', label: '2 gün önce' },
  { key: '3', label: '3 gün önce' },
  { key: '7', label: 'Geçen hafta' },
];

const COPY = {
  lost: {
    eyebrow: 'Kayıp ilanı',
    headline: 'Neyi kaybettin?',
    where: 'Nerede, ne zaman?',
    secretTitle: 'Gizli bilgi · kimse görmez',
    secretHint: 'Eşleşmede en çok bu bilgi işe yarar. Yalnız senin bilebileceğin ayrıntıları yaz: içindeki isim, doğum tarihi, numara, çıkartma, çizik, içindeki eşyalar.',
    secretPlaceholder: 'Ayşe Kaya, 12.03.2004 · içinde 2 banka kartı ve kedi çıkartması var',
    submit: 'Kayıp ilanı ver',
  },
  found: {
    eyebrow: 'Bulunan eşya',
    headline: 'Ne buldun?',
    where: 'Nerede, ne zaman buldun?',
    secretTitle: 'Gizli not · sahibini doğrulamak için',
    secretHint: 'İlk bakışta görünmeyen ayrıntıları yaz: karttaki isim, içindeki eşyalar, iz ve işaretler. Sistem bunları sahibinin yazdıklarıyla karşılaştırır, kimseye göstermez.',
    secretPlaceholder: 'Kartta AYŞE KAYA yazıyor, içinde Ziraat kartı ve vesikalık var',
    submit: 'Bulunan eşyayı bildir',
  },
} as const;

const PHOTO_H = 200;

export default function ItemForm({ kind }: { kind: Kind }) {
  const copy = COPY[kind];
  const { t } = useTheme();
  const accent = kind === 'lost' ? t.lost : t.found;
  const accentInk = kind === 'lost' ? t.lostInk : t.foundInk;
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [upload, setUpload] = useState<UploadResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [category, setCategory] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState<string | null>(null);
  const [brand, setBrand] = useState('');
  const [locationName, setLocationName] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [daysAgo, setDaysAgo] = useState('0');
  const [secret, setSecret] = useState('');
  const [saving, setSaving] = useState(false);

  async function pick(source: 'camera' | 'library') {
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6 };
    let result: ImagePicker.ImagePickerResult;
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return notify('Kamera izni gerekli');
      result = await ImagePicker.launchCameraAsync(opts);
    } else {
      result = await ImagePicker.launchImageLibraryAsync(opts);
    }
    if (result.canceled) return;
    const uri = result.assets[0].uri;
    setPhotoUri(uri);
    setUpload(null);
    setAnalyzing(true);
    try {
      const res = await api.uploadPhoto(uri);
      setUpload(res);
      const sg = res.suggestion;
      // Fotoğraftan gelen öneriyi yalnız boş alanlara yaz; kullanıcının yazdığını ezme.
      if (sg.category && sg.category !== 'diger') setCategory((c) => c ?? sg.category);
      if (sg.title) setTitle((v) => v || sg.title);
      if (sg.description) setDescription((d) => d || sg.description);
      if (sg.color) setColor((c) => c ?? sg.color);
      if (sg.brand) setBrand((b) => b || sg.brand!);
    } catch (e: any) {
      notify('Fotoğraf yüklenemedi', e.message);
      setPhotoUri(null);
    } finally {
      setAnalyzing(false);
    }
  }

  async function addMyLocation() {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) return notify('Konum izni verilmedi');
    const pos = await Location.getCurrentPositionAsync({});
    setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
  }

  async function submit() {
    if (!category) return notify('Kategori seç');
    if (title.trim().length < 2) return notify('Kısa bir başlık yaz');
    if (analyzing) return;
    setSaving(true);
    try {
      const item = await api.createItem({
        kind, category, title, description, color, brand: brand || null,
        location_name: locationName, lat: coords?.lat ?? null, lng: coords?.lng ?? null,
        event_date: isoDaysAgo(Number(daysAgo)), upload_id: upload?.upload_id ?? null, secret_details: secret,
      });
      // Geri okuyla forma değil ana sayfaya dönülsün.
      router.replace({ pathname: '/item/[id]', params: { id: String(item.id), created: '1' } });
    } catch (e: any) {
      notify('İlan kaydedilemedi', e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen header={<Header back eyebrow={copy.eyebrow} eyebrowColor={accent} title={copy.headline} />} gap={22}>
      <Step n="01" title="Fotoğraf">
        <View style={{
          height: PHOTO_H, borderRadius: 12, borderWidth: 1, borderColor: t.rule, borderStyle: photoUri ? 'solid' : 'dashed',
          overflow: 'hidden', backgroundColor: t.card,
        }}>
          {photoUri ? (
            <>
              <Image source={{ uri: photoUri }} style={{ width: '100%', height: '100%' }} />
              {analyzing ? <ScanLine height={PHOTO_H} color={accent} /> : null}
            </>
          ) : (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
              <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: t.soft }}>fotoğraf yok</Text>
            </View>
          )}
        </View>
        {analyzing || upload ? <Readout analyzing={analyzing} upload={upload} accent={accent} /> : null}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Kamera" color={accent} onPress={() => pick('camera')} style={{ flex: 1 }} />
          <Button title="Galeri" variant="ghost" color={accent} textColor={accentInk} onPress={() => pick('library')} style={{ flex: 1 }} />
        </View>
      </Step>

      <Step n="02" title="Ne?">
        <Chips color={accent} value={category} onChange={setCategory}
          options={Object.entries(CATEGORIES).map(([key, label]) => ({ key, label }))} />
        <Field label="Başlık" value={title} onChangeText={setTitle} placeholder="Siyah deri cüzdan" maxLength={120} />
        <Field label="Ayırt edici özellikler" value={description} onChangeText={setDescription} multiline
          placeholder="Köşesi yıpranmış, içinde fermuarlı bölme var" maxLength={2000} />
        <Eyebrow>Renk</Eyebrow>
        <Chips color={accent} value={color} onChange={setColor}
          options={Object.entries(COLORS).map(([key, c]) => ({ key, label: c.label, swatch: c.hex }))} />
        <Field label="Marka / model" value={brand} onChangeText={setBrand} maxLength={60} placeholder="varsa" />
      </Step>

      <Step n="03" title={copy.where}>
        <Chips color={accent} value={locationName} onChange={setLocationName}
          options={LOCATIONS.map((l) => ({ key: l, label: l }))} />
        <Button title={coords ? 'Konum eklendi ✓' : 'Bulunduğum konumu ekle'} variant="ghost" color={t.rule} textColor={t.ink}
          onPress={addMyLocation} />
        <Chips color={accent} value={daysAgo} onChange={setDaysAgo} options={DATE_OPTIONS} />
      </Step>

      <Step n="04" title="Gizli bilgi">
        <Text style={{ fontFamily: fonts.body, fontSize: 13.5, lineHeight: 19, color: t.soft }}>{copy.secretHint}</Text>
        <Sealed title={copy.secretTitle}>
          <TextInput value={secret} onChangeText={setSecret} multiline maxLength={1000}
            placeholder={copy.secretPlaceholder} placeholderTextColor="#7D89A3" style={sealInput(t)} />
        </Sealed>
      </Step>

      <Button big title={`${copy.submit}  →`} color={accent} onPress={submit} loading={saving} disabled={analyzing} />
    </Screen>
  );
}

/** Fotoğraf analizinin dökümü: ne okundu, ne sansürlendi. */
function Readout({ analyzing, upload, accent }: { analyzing: boolean; upload: UploadResult | null; accent: string }) {
  const { t } = useTheme();
  const rows: [string, React.ReactNode][] = analyzing
    ? [['durum', 'taranıyor…']]
    : [
        ['tür', CATEGORIES[upload!.suggestion.category] ?? '—'],
        ['renk', upload!.suggestion.color ? COLORS[upload!.suggestion.color]?.label : '—'],
        ['marka', upload!.suggestion.brand || '—'],
        ['kişisel bilgi', upload!.private_info_found
          ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: t.ink }}>{upload!.private_info_found} bilgi gizlendi</Text>
              <Redacted widths={Array.from({ length: Math.min(upload!.private_info_found, 3) }, (_, i) => [34, 22, 28][i])} />
            </View>
          : 'okunmadı'],
        ['analiz', upload!.source === 'deepseek' ? 'OCR + DeepSeek' : 'OCR (yerel)'],
      ];
  return (
    <View style={{ borderLeftWidth: 3, borderColor: accent, paddingLeft: space.md, gap: 6 }}>
      {rows.map(([k, v]) => (
        <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ width: 96, fontFamily: fonts.semi, fontSize: 11, letterSpacing: 1, color: t.soft }}>{caps(k)}</Text>
          {typeof v === 'string' ? <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: t.ink }}>{v}</Text> : v}
        </View>
      ))}
    </View>
  );
}
