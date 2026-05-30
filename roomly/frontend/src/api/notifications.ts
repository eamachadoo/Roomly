import { API_CONFIG } from './config';

export interface Notification {
  id: number;
  user_id: number;
  type: string;
  title: string;
  body: string;
  read: boolean;
  created_at: string;
  priority: 'low' | 'normal' | 'high' | 'critical';
}

async function safeJson(res: Response): Promise<any> {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Server returned non-JSON response (HTTP ${res.status}): ${text.slice(0, 120)}`);
  }
}

export const notificationApi = {
  async getAll(token: string, unreadOnly = false): Promise<Notification[]> {
    const url = `${API_CONFIG.BASE_URL}/notifications${unreadOnly ? '?unread_only=true' : ''}`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    const data = await safeJson(res);
    if (!res.ok) throw new Error(data.error || 'Failed to fetch notifications');
    return data.notifications ?? [];
  },

  async markRead(id: number, token: string): Promise<void> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/notifications/${id}/read`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const data = await safeJson(res).catch(() => ({}));
      throw new Error(data.error || 'Failed to mark notification as read');
    }
  },

  async markAllRead(token: string): Promise<void> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/notifications/read-all`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const data = await safeJson(res).catch(() => ({}));
      throw new Error(data.error || 'Failed to mark all notifications as read');
    }
  },

  async deleteMany(ids: number[], token: string): Promise<void> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/notifications`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ ids }),
    });
    if (!res.ok) {
      const data = await safeJson(res).catch(() => ({}));
      throw new Error(data.error || 'Failed to delete notifications');
    }
  },
};
