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

let token: string | null = null;
export const setToken = (t: string | null) => {
  token = t;
};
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

export type User = { id: number; email: string; full_name: string; phone: string | null };
export type Kind = 'lost' | 'found';
export type Suggestion = { category: string; title: string; color: string | null; brand: string | null; description: string };
export type UploadResult = { upload_id: string; suggestion: Suggestion; private_info_found: number; source: string };
export type Item = {
  id: number; kind: Kind; status: string; category: string; title: string; description: string;
  color: string | null; brand: string | null; location_name: string | null; event_date: string;
  has_photo: boolean; secret_details: string; match_count: number; best_score: number | null;
};
export type ItemInput = {
  kind: Kind; category: string; title: string; description: string; color: string | null; brand: string | null;
  location_name: string | null; lat: number | null; lng: number | null; event_date: string;
  upload_id: string | null; secret_details: string;
};
export type Match = {
  id: number; status: 'suggested' | 'claimed' | 'approved' | 'rejected' | 'returned';
  score: number; percent: number; reasons: string[]; role: 'owner' | 'finder'; my_item_id: number;
  other: {
    id: number; category: string; title: string; color: string | null; location_name: string | null;
    event_date: string; description: string | null; has_photo: boolean; secret_details: string | null;
  };
  claim_message: string | null;
  contact: { full_name: string; email: string; phone: string | null } | null;
  message_count: number;
  can_message: boolean;
};
export type ChatMessage = { id: number; mine: boolean; sender: string; body: string; created_at: string };
export type Conversation = {
  match_id: number; status: Match['status']; role: Match['role']; kind: Kind; title: string;
  last_body: string | null; last_at: string; last_mine: boolean; unread: number;
};

export const api = {
  login: (email: string, password: string) =>
    request<{ token: string; user: User }>('/auth/login', json('POST', { email, password })),
  register: (data: { email: string; password: string; full_name: string; phone?: string }) =>
    request<{ token: string; user: User }>('/auth/register', json('POST', data)),
  me: () => request<User>('/auth/me'),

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
  itemMatches: (id: number) => request<Match[]>(`/items/${id}/matches`),
  photoUrl: (id: number) => `${API_URL}/items/${id}/photo`,

  conversations: () => request<Conversation[]>('/conversations'),
  match: (id: number) => request<Match>(`/matches/${id}`),
  claim: (id: number, message: string) => request<Match>(`/matches/${id}/claim`, json('POST', { message })),
  approve: (id: number) => request<Match>(`/matches/${id}/approve`, json('POST')),
  reject: (id: number) => request<Match>(`/matches/${id}/reject`, json('POST')),
  returned: (id: number) => request<Match>(`/matches/${id}/returned`, json('POST')),
  messages: (id: number) => request<ChatMessage[]>(`/matches/${id}/messages`),
  sendMessage: (id: number, body: string) => request<ChatMessage>(`/matches/${id}/messages`, json('POST', { body })),
};
