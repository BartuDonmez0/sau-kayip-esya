import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, Text, TextInput, View } from 'react-native';

import {
  Button, Card, Chips, Field, Header, ScanLine, Screen, Sealed, sealInput, Step,
} from '@/components/ui';
import { api, Kind, UploadResult } from '@/lib/api';
import { CATEGORIES, COLORS, fonts, isoDaysAgo, LOCATIONS } from '@/lib/constants';
import { notify } from '@/lib/notify';
import { memoryPrompt } from '@/lib/memoryPrompts';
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
    secretTitle: 'Sahiplik doğrulama bilgisi',
    secretHint: 'Eşleşme sohbeti açılırsa bu bilgi bulan kişiye gösterilir. İlanında herkese açık olmaz.',
    secretPlaceholder: 'Ayşe Kaya, 12.03.2004 · içinde 2 banka kartı ve kedi çıkartması var',
    submit: 'Kayıp ilanı ver',
  },
  found: {
    eyebrow: 'Bulunan eşya',
    headline: 'Ne buldun?',
    where: 'Nerede, ne zaman buldun?',
    secretTitle: 'Gizli not · sahibini doğrulamak için',
    secretHint: 'İlk bakışta görünmeyen ayrıntıları yaz. Bu not sahibine gösterilmez; eşleşme değerlendirmesinde kullanılır.',
    secretPlaceholder: 'Kartta AYŞE KAYA yazıyor, içinde Ziraat kartı ve vesikalık var',
    submit: 'Bulunan eşyayı bildir',
  },
} as const;

const PHOTO_H = 200;

export default function ItemForm({ kind }: { kind: Kind }) {
  const copy = COPY[kind];
  const { t } = useTheme();
  const accent = kind === 'lost' ? t.lost : t.found;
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
  const [photoBusy, setPhotoBusy] = useState(false);
  const uploadLock = useRef(false);
  const uploadRun = useRef(0);
  const titleEdited = useRef(false);
  const descriptionEdited = useRef(false);
  const categoryEdited = useRef(false);
  const colorEdited = useRef(false);
  const brandEdited = useRef(false);
  const sessionId = useRef('');
  const startedAt = useRef(0);
  const prompt = memoryPrompt(kind, category, title, description);

  useEffect(() => {
    sessionId.current = `journey-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    startedAt.current = Date.now();
    api.trackJourney({ session_id: sessionId.current, kind, event: 'started' }).catch(() => {});
    return () => {
      uploadRun.current += 1;
      uploadLock.current = false;
    };
  }, [kind]);

  async function pick(source: 'camera' | 'library') {
    if (uploadLock.current) return;
    uploadLock.current = true;
    const run = ++uploadRun.current;
    setPhotoBusy(true);
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6 };
    try {
      let result: ImagePicker.ImagePickerResult;
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (run !== uploadRun.current) return;
        if (!perm.granted) return notify('Kamera izni gerekli');
        result = await ImagePicker.launchCameraAsync(opts);
      } else {
        result = await ImagePicker.launchImageLibraryAsync(opts);
      }
      if (result.canceled || run !== uploadRun.current) return;
      const uri = result.assets[0].uri;
      setPhotoUri(uri);
      setUpload(null);
      setAnalyzing(true);
      const res = await api.uploadPhoto(uri);
      if (run !== uploadRun.current) return;
      setUpload(res);
      const sg = res.suggestion;
      if (!categoryEdited.current && sg.category && sg.category !== 'diger') setCategory((c) => c ?? sg.category);
      if (!titleEdited.current && sg.title) setTitle((v) => v || sg.title);
      if (!descriptionEdited.current && sg.description) setDescription((d) => d || sg.description);
      if (!colorEdited.current && sg.color) setColor((c) => c ?? sg.color);
      if (!brandEdited.current && sg.brand) setBrand((b) => b || sg.brand!);
    } catch (e: any) {
      if (run === uploadRun.current) {
        notify('Fotoğraf yüklenemedi', e.message);
        setPhotoUri(null);
      }
    } finally {
      if (run === uploadRun.current) {
        setAnalyzing(false);
        uploadLock.current = false;
        setPhotoBusy(false);
      }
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
      if (sessionId.current) {
        api.trackJourney({ session_id: sessionId.current, kind, event: 'submitted', elapsed_seconds: Math.max(0, Math.round((Date.now() - startedAt.current) / 1000)) }).catch(() => {});
      }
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
      <Text style={{ fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: t.soft }}>
        Birkaç ayrıntı vererek ilanını hazırla. Fotoğraf eklemek isteğe bağlı.
      </Text>
      <Step n="01" title="Fotoğraf (isteğe bağlı)">
        <View style={{
          height: PHOTO_H, borderRadius: 16, borderWidth: 1, borderColor: t.rule, borderStyle: photoUri ? 'solid' : 'dashed',
          overflow: 'hidden', backgroundColor: t.card,
        }}>
          {photoUri ? (
            <>
              <Image source={{ uri: photoUri }} style={{ width: '100%', height: '100%' }} />
              {analyzing ? <ScanLine height={PHOTO_H} color={accent} /> : null}
            </>
          ) : (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
              <Text style={{ fontFamily: fonts.semi, fontSize: 16, color: t.ink, textAlign: 'center' }}>Fotoğraf eklemek zorunlu değil</Text>
              <Text style={{ fontFamily: fonts.body, fontSize: 13, lineHeight: 19, color: t.soft, textAlign: 'center', marginTop: 6 }}>
                Eşyanı daha iyi tarif etmeye yardımcı olabilir.
              </Text>
            </View>
          )}
        </View>
        <Text style={{ fontFamily: fonts.body, fontSize: 12.5, lineHeight: 18, color: t.soft }}>
          Fotoğrafın çekim ve konum bilgileri kayıttan önce silinir.
        </Text>
        {analyzing ? (
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <ActivityIndicator color={accent} />
            <Text accessibilityRole="text" accessibilityLiveRegion="polite" style={{ fontFamily: fonts.medium, fontSize: 14, color: t.ink }}>
              Fotoğraf inceleniyor…
            </Text>
          </Card>
        ) : upload ? (
          <Card style={{ borderColor: accent + '55' }}>
            <Text accessibilityRole="text" accessibilityLiveRegion="polite" style={{ fontFamily: fonts.semi, fontSize: 16, color: t.ink }}>
              Taslağın hazır
            </Text>
            <Text style={{ fontFamily: fonts.body, fontSize: 13, lineHeight: 19, color: t.soft }}>
              Fotoğraftan gelen öneriler formda düzenlenebilir.
            </Text>
            {upload.private_info_found ? (
              <Text style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 19, color: t.ink }}>
                Okunan {upload.private_info_found} kişisel bilgi ilan taslağına aktarılmadı.
              </Text>
            ) : null}
            {upload.quality_warnings?.length ? (
              <View accessibilityRole="text" style={{ borderTopWidth: 1, borderColor: t.rule, paddingTop: 10, marginTop: 2 }}>
                <Text style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 19, color: t.soft }}>
                  {upload.quality_warnings.join(' ')} Başka bir fotoğraf deneyebilir veya bu fotoğrafla devam edebilirsin.
                </Text>
              </View>
            ) : null}
          </Card>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PhotoAction title="Kamera ile çek" label="Kamera ile fotoğraf çek" color={accent} onPress={() => pick('camera')} disabled={photoBusy} />
          <PhotoAction title="Galeriden seç" label="Galeriden fotoğraf seç" color={accent} onPress={() => pick('library')} disabled={photoBusy} secondary />
        </View>
        {photoUri ? <PhotoAction title="Fotoğrafı kaldır" label="Seçilen fotoğrafı kaldır" color={t.soft}
          onPress={() => { setPhotoUri(null); setUpload(null); }} disabled={photoBusy} secondary /> : null}
      </Step>

      <Step n="02" title="Eşyayı anlat">
        <Chips color={accent} value={category} onChange={(value) => { categoryEdited.current = true; setCategory(value); }}
          options={Object.entries(CATEGORIES).map(([key, label]) => ({ key, label }))} />
        <Field label="Başlık" value={title} onChangeText={(value) => { titleEdited.current = true; setTitle(value); }} placeholder="Siyah deri cüzdan" maxLength={120} />
        <View style={{ gap: 12, padding: 14, borderRadius: 16, backgroundColor: t.card, borderWidth: 1, borderColor: t.rule }}>
          <Text style={{ fontFamily: fonts.semi, fontSize: 14, color: t.ink }}>İsteğe bağlı ayrıntılar</Text>
          <Text style={{ fontFamily: fonts.body, fontSize: 12.5, lineHeight: 18, color: t.soft }}>Bildiğin kadarını ekle; boş bırakabilirsin.</Text>
          <Field label="Kısa tarif" value={description} onChangeText={(value) => { descriptionEdited.current = true; setDescription(value); }} multiline
            placeholder="Köşesi yıpranmış, içinde fermuarlı bölme var" maxLength={2000} />
          <Text style={{ fontFamily: fonts.semi, fontSize: 13, color: t.ink }}>Renk</Text>
          <Chips color={accent} value={color} onChange={(value) => { colorEdited.current = true; setColor(value); }}
            options={Object.entries(COLORS).map(([key, c]) => ({ key, label: c.label, swatch: c.hex }))} />
          <Field label="Marka veya model" value={brand} onChangeText={(value) => { brandEdited.current = true; setBrand(value); }} maxLength={60} placeholder="Varsa" />
        </View>
      </Step>

      <Step n="03" title={kind === 'lost' ? 'Nerede ve ne zaman kaybettin?' : 'Nerede ve ne zaman buldun?'}>
        <Chips color={accent} value={locationName} onChange={setLocationName}
          options={LOCATIONS.map((l) => ({ key: l, label: l }))} />
        <Button title={coords ? 'Konum eklendi ✓' : 'Bulunduğum konumu ekle'} variant="ghost" color={t.rule} textColor={t.ink}
          onPress={addMyLocation} />
        <Chips color={accent} value={daysAgo} onChange={setDaysAgo} options={DATE_OPTIONS} />
      </Step>

      <Step n="04" title="Gizli bilgi">
        <Text style={{ fontFamily: fonts.body, fontSize: 13.5, lineHeight: 19, color: t.soft }}>{copy.secretHint}</Text>
        {category ? <Text style={{ fontFamily: fonts.semi, fontSize: 13, lineHeight: 19, color: t.ink }}>{prompt}</Text> : null}
        <Sealed title={copy.secretTitle}>
          <TextInput value={secret} onChangeText={setSecret} multiline maxLength={1000}
            placeholder={copy.secretPlaceholder} placeholderTextColor="#7D89A3" style={sealInput(t)} />
        </Sealed>
      </Step>

      <Button big title={`${copy.submit}  →`} color={accent} onPress={submit} loading={saving} disabled={analyzing} />
    </Screen>
  );
}

function PhotoAction({ title, label, color, onPress, disabled, secondary = false }: {
  title: string; label: string; color: string; onPress: () => void; disabled: boolean; secondary?: boolean;
}) {
  const { t } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => ({ flex: 1, minHeight: 48, borderRadius: 12, borderWidth: secondary ? 1 : 0, borderColor: color,
        alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12,
        backgroundColor: secondary ? 'transparent' : color, opacity: disabled ? 0.45 : pressed ? 0.82 : 1 })}>
      <Text style={{ fontFamily: fonts.semi, fontSize: 14, color: secondary ? t.ink : '#FFFFFF' }}>{title}</Text>
    </Pressable>
  );
}
