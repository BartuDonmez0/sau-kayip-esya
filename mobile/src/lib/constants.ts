export const colors = {
  primary: '#0B3D91',
  primarySoft: '#E8EEF9',
  lost: '#C2410C',
  lostSoft: '#FFF1E8',
  found: '#15803D',
  foundSoft: '#EAF7EE',
  text: '#111827',
  muted: '#6B7280',
  border: '#E5E7EB',
  bg: '#F7F8FA',
  card: '#FFFFFF',
  danger: '#B91C1C',
};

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
  suggested: 'Öneri',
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
