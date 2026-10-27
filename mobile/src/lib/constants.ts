// Renkler tema ile değişir: lib/theme.tsx (useTheme).

/** 4'ün katları; tüm ekranlar bu ölçülerle hizalanır. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 };

/** En küçük dokunma alanı (Apple 44pt, Material 48dp). */
export const TOUCH = 48;

/** Web'de geniş ekranda uygulama bu boyutta bir telefon çerçevesinde gösterilir. */
export const PHONE = { width: 402, height: 874 };

/** Eşleşme bu yüzdenin altındaysa gösterilmez (backend match_show_score ile aynı). */
export const SHOW_PERCENT = 70;

// Tek aile: Hanken Grotesk. Fraunces yalnız ana sayfadaki Kaybettim / Buldum kutularında.
export const fonts = {
  body: 'HankenGrotesk_400Regular',
  medium: 'HankenGrotesk_500Medium',
  semi: 'HankenGrotesk_600SemiBold',
  bold: 'HankenGrotesk_700Bold',
  ticket: 'Fraunces_700Bold',
};


const MONTHS = ['OCAK', 'ŞUBAT', 'MART', 'NİSAN', 'MAYIS', 'HAZİRAN', 'TEMMUZ', 'AĞUSTOS', 'EYLÜL', 'EKİM', 'KASIM', 'ARALIK'];
const DAYS = ['PAZAR', 'PAZARTESİ', 'SALI', 'ÇARŞAMBA', 'PERŞEMBE', 'CUMA', 'CUMARTESİ'];

export function todayStamp(): string {
  const d = new Date();
  return `${d.getDate()} ${MONTHS[d.getMonth()]} · ${DAYS[d.getDay()]}`;
}

export const ticketNo = (id: number) => `#${String(id).padStart(4, '0')}`;

export const CATEGORIES: Record<string, string> = {
  cuzdan: 'Cüzdan',
  anahtar: 'Anahtar',
  telefon: 'Telefon',
  kimlik_kart: 'Kimlik / kart',
  kitap_defter: 'Kitap / defter',
  canta: 'Çanta',
  elektronik: 'Elektronik',
  gozluk: 'Gözlük',
  kiyafet: 'Kıyafet',
  taki_saat: 'Takı / saat',
  diger: 'Diğer',
};

export const COLORS: Record<string, { label: string; hex: string }> = {
  siyah: { label: 'Siyah', hex: '#111111' },
  beyaz: { label: 'Beyaz', hex: '#FFFFFF' },
  gri: { label: 'Gri', hex: '#9CA3AF' },
  kahverengi: { label: 'Kahverengi', hex: '#7C4A1E' },
  bej: { label: 'Bej', hex: '#D9C3A0' },
  kirmizi: { label: 'Kırmızı', hex: '#DC2626' },
  turuncu: { label: 'Turuncu', hex: '#F97316' },
  sari: { label: 'Sarı', hex: '#FACC15' },
  yesil: { label: 'Yeşil', hex: '#16A34A' },
  mavi: { label: 'Mavi', hex: '#2563EB' },
  lacivert: { label: 'Lacivert', hex: '#1E3A8A' },
  mor: { label: 'Mor', hex: '#7C3AED' },
  pembe: { label: 'Pembe', hex: '#EC4899' },
  gumus: { label: 'Gümüş', hex: '#C0C0C0' },
  altin: { label: 'Altın', hex: '#D4AF37' },
  cok_renkli: { label: 'Çok renkli', hex: '#A78BFA' },
};

// SAÜ Esentepe kampüsünde sık geçen yerler; listede yoksa "Diğer".
export const LOCATIONS = [
  'Kütüphane',
  'Yemekhane',
  'Mühendislik Fakültesi',
  'Fen-Edebiyat',
  'İİBF',
  'Rektörlük',
  'Kongre Merkezi',
  'Spor Salonu',
  'Otobüs Durağı',
  'Yurtlar',
  'Otopark',
  'Diğer',
];

export const STATUS_LABELS: Record<string, string> = {
  open: 'Açık',
  matched: 'Eşleşti',
  returned: 'Teslim edildi',
  closed: 'Kapatıldı',
  suggested: 'Olası eşleşme',
  claimed: 'Sahiplenme talebi',
  approved: 'Onaylandı',
  rejected: 'Reddedildi',
};

export function isoDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}
