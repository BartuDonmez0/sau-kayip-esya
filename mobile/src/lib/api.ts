import Constants from 'expo-constants';
import { Platform } from 'react-native';

// Telefon ve bilgisayar aynı ağdayken Expo, geliştirme sunucusunun adresini (ör. 192.168.1.5:8081)
// hostUri olarak verir; API aynı bilgisayarda 18380'de çalışır (compose API_PORT). Docker web derlemesi EXPO_PUBLIC_API_URL=/api
// ile aynı kökenden nginx proxy'sine gider.
function resolveApiUrl(): string {
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL;
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${host ?? 'localhost'}:${process.env.EXPO_PUBLIC_API_PORT ?? '18380'}`;
}

export const API_URL = resolveApiUrl();

/** Canlı kanal adresi. Web derlemesinde API göreli (/api) olduğu için sayfanın adresinden kurulur. */
export function wsUrl(): string {
  const base = API_URL.startsWith('/') && typeof window !== 'undefined'
    ? `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}${API_URL}`
    : API_URL.replace(/^http/, 'ws');
  return `${base}/ws?token=${encodeURIComponent(token ?? '')}`;
}

let token: string | null = null;
export const setToken = (t: string | null) => {
  token = t;
};
export const getToken = () => token;
export const authHeaders = (): Record<string, string> => (token ? { Authorization: `Bearer ${token}` } : {});

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(API_URL + path, { ...init, headers: { ...authHeaders(), ...(init.headers as object) } });
  } catch {
    throw new ApiError(0, `Sunucuya ulaşılamadı (${API_URL}). Telefon ve bilgisayar aynı ağda mı?`);
  }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = body?.detail;
    const msg = typeof detail === 'string' ? detail : Array.isArray(detail) ? detail.map((d: any) => d.msg).join('\n') : 'Bir hata oluştu';
    throw new ApiError(res.status, msg);
  }
  return body as T;
}

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: body === undefined ? undefined : JSON.stringify(body),
});

export type User = { id: number; email: string; full_name: string; phone: string | null; is_admin: boolean };
export type Kind = 'lost' | 'found';
export type Suggestion = { category: string; title: string; color: string | null; brand: string | null; description: string };
export type UploadResult = { upload_id: string; suggestion: Suggestion; private_info_found: number; source: string; quality_warnings: string[] };
export type Item = {
  id: number; kind: Kind; status: string; category: string; title: string; description: string;
  color: string | null; brand: string | null; location_name: string | null; event_date: string;
  has_photo: boolean; secret_details: string; match_count: number;
  active_until: string | null; needs_answer: boolean;
};
export type ItemInput = {
  kind: Kind; category: string; title: string; description: string; color: string | null; brand: string | null;
  location_name: string | null; lat: number | null; lng: number | null; event_date: string;
  upload_id: string | null; secret_details: string;
};
export type MatchStatus = 'suggested' | 'requested' | 'chatting' | 'approved' | 'rejected' | 'returned';
/** Kullanıcıya giden eşleşme: skor yok, eşleştirmeyi sistem arkada yapar. */
export type Match = {
  id: number; status: MatchStatus; role: 'owner' | 'finder'; my_item_id: number;
  other: {
    id: number; category: string; title: string; color: string | null; location_name: string | null;
    event_date: string; description: string | null; has_photo: boolean; secret_details: string | null;
  };
  contact: { full_name: string; email: string; phone: string | null } | null;
  message_count: number;
  delivery_plan: DeliveryPlan | null;
  handover_code: string | null; // yalnız sahibe, teslim onaylıyken
  reported: boolean;
  can_message: boolean;
  my_ok: boolean;     // ben onayladım
  other_ok: boolean;  // karşı taraf onayladı
  other_online: boolean;
};
export type DeliveryPlan = { meeting_place: string; proposed_at: string; proposed_by: 'owner' | 'finder'; status: 'proposed' | 'confirmed' | 'reschedule_requested' };
export type ChatMessage = { id: number; mine: boolean; sender: string; body: string; created_at: string; read: boolean };
export type ChatSummary = {
  match_id: number; status: MatchStatus; role: 'owner' | 'finder'; title: string; category: string; name: string;
  last_message: string | null; last_at: string | null; unread: number; other_online: boolean;
};

export const api = {
  login: (email: string, password: string) =>
    request<{ token: string; user: User }>('/auth/login', json('POST', { email, password })),
  register: (data: { email: string; password: string; full_name: string; phone?: string }) =>
    request<{ token: string; user: User }>('/auth/register', json('POST', data)),
  me: () => request<User>('/auth/me'),
  setPushToken: (token: string | null) => request<void>('/auth/push-token', json('POST', { token })),

  uploadPhoto: async (uri: string) => {
    const form = new FormData();
    if (Platform.OS === 'web') {
      // Web'de seçilen dosya blob/data URI olarak gelir; gerçek Blob'a çevrilip gönderilir.
      form.append('file', await (await fetch(uri)).blob(), 'photo.jpg');
    } else {
      form.append('file', { uri, name: 'photo.jpg', type: 'image/jpeg' } as any);
    }
    return request<UploadResult>('/uploads', { method: 'POST', body: form });
  },
  createItem: (data: ItemInput) => request<Item>('/items', json('POST', data)),
  myItems: () => request<Item[]>('/items/mine'),
  closeItem: (id: number) => request<void>(`/items/${id}`, { method: 'DELETE' }),
  updateItemDetails: (id: number, data: { secret_details: string }) => request<Item>(`/items/${id}/details`, json('PATCH', data)),
  itemMatches: (id: number) => request<Match[]>(`/items/${id}/matches`),
  photoUrl: (id: number) => `${API_URL}/items/${id}/photo`,

  match: (id: number) => request<Match>(`/matches/${id}`),
  chats: () => request<ChatSummary[]>('/chats'),
  approve: (id: number) => request<Match>(`/matches/${id}/approve`, json('POST')),
  reject: (id: number) => request<Match>(`/matches/${id}/reject`, json('POST')),
  returned: (id: number, code: string) => request<Match>(`/matches/${id}/returned`, json('POST', { code })),
  report: (id: number, data: { reason: ReportReason; note?: string; block: boolean }) =>
    request<Match>(`/matches/${id}/report`, json('POST', data)),
  extendItem: (id: number) => request<Item>(`/items/${id}/extend`, json('POST')),
  proposeDeliveryPlan: (id: number, data: { meeting_place: string; proposed_at: string; thank_you?: string }) => request<Match>(`/matches/${id}/delivery-plan`, json('POST', data)),
  confirmDeliveryPlan: (id: number, data: { proposed_at?: string } = {}) => request<Match>(`/matches/${id}/delivery-plan/confirm`, json('POST', data)),
  trackJourney: (data: { session_id: string; kind: Kind; event: 'started' | 'submitted'; elapsed_seconds?: number }) => request<void>('/journey-events', json('POST', data)),
  messages: (id: number) => request<ChatMessage[]>(`/matches/${id}/messages`),
  sendMessage: (id: number, body: string) => request<ChatMessage>(`/matches/${id}/messages`, json('POST', { body })),

  admin: {
    stats: () => request<AdminStats>('/admin/stats'),
    journeyMetrics: () => request<{ started: number; submitted: number; unfinished: number; median_seconds: number | null; rejected: number; returned: number; resolved: number }>('/admin/journey-metrics'),
    users: () => request<AdminUser[]>('/admin/users'),
    userItems: (id: number) => request<AdminItem[]>(`/admin/users/${id}/items`),
    items: () => request<AdminItem[]>('/admin/items'),
    matches: () => request<AdminMatch[]>('/admin/matches'),
    match: (id: number) => request<AdminMatch>(`/admin/matches/${id}`),
    messages: (id: number) => request<AdminMessage[]>(`/admin/matches/${id}/messages`),
    reports: () => request<AdminReport[]>('/admin/reports'),
    resolveReport: (id: number) => request<AdminReport>(`/admin/reports/${id}/resolve`, json('POST')),
    suspend: (id: number, suspended: boolean) => request<AdminUser>(`/admin/users/${id}/suspend`, json('POST', { suspended })),
  },
};

// Yönetici paneli: skor ve gizli bilgiler yalnız burada.
export type AdminStats = {
  users: number; lost_open: number; found_open: number; items_total: number;
  matches: Record<string, number>; messages: number; auto_match_percent: number; reports_open: number;
};
export type AdminUser = { id: number; email: string; full_name: string; phone: string | null; created_at: string; lost: number; found: number;
  suspended: boolean; reports: number };
export type AdminItem = {
  id: number; kind: Kind; status: string; category: string; title: string; description: string; color: string | null;
  location_name: string | null; event_date: string; secret_details: string; has_photo: boolean;
  owner_id: number; owner_name: string; owner_email: string; created_at: string;
};
export type AdminMatch = {
  id: number; status: MatchStatus; score: number; percent: number; auto: boolean; owner_ok: boolean; finder_ok: boolean;
  parts: Record<string, number | null>; reasons: string[]; lost: AdminItem; found: AdminItem;
  message_count: number; created_at: string; last_message_at: string | null;
  visual_meta?: { method: string; calibrated: boolean; status: string } | null;
};
export type AdminMessage = { id: number; sender_name: string; sender_role: 'owner' | 'finder'; body: string; created_at: string; read: boolean };

export type ReportReason = 'spam' | 'harassment' | 'fake_claim' | 'other';
export type AdminReport = {
  id: number; match_id: number; match_title: string; reporter_id: number; reporter_name: string;
  reported_id: number; reported_name: string; reported_suspended: boolean; reason: ReportReason; note: string;
  blocked: boolean; status: 'open' | 'resolved'; created_at: string;
};
