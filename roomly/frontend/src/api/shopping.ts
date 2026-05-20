import { API_CONFIG } from './config';

export interface ShoppingItem {
  id: number;
  household_id: number;
  name: string;
  quantity: string;
  added_by_user_id: number;
  is_personal: boolean;
  claimed_by_user_id: number;
  completed: boolean;
  created_at: number;
}

async function safeJson(res: Response): Promise<any> {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Server returned non-JSON response (HTTP ${res.status}): ${text.slice(0, 120)}`);
  }
}

export const shoppingApi = {
  async getItems(householdId: number, token: string): Promise<ShoppingItem[]> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/shopping`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await safeJson(res);
    if (!res.ok) throw new Error(data.error || 'Failed to fetch shopping list');
    return data.items ?? [];
  },

  async addItem(householdId: number, name: string, isPersonal: boolean, token: string, quantity = ''): Promise<ShoppingItem> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/shopping`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name, quantity, is_personal: isPersonal }),
    });
    const data = await safeJson(res);
    if (!res.ok) throw new Error(data.error || 'Failed to add item');
    return data.item;
  },

  async completeItem(householdId: number, itemId: number, token: string): Promise<void> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/shopping/${itemId}/complete`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const data = await safeJson(res).catch(() => ({}));
      throw new Error(data.error || 'Failed to complete item');
    }
  },

  async uncompleteItem(householdId: number, itemId: number, token: string): Promise<void> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/shopping/${itemId}/uncomplete`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const data = await safeJson(res).catch(() => ({}));
      throw new Error(data.error || 'Failed to uncomplete item');
    }
  },

  async deleteItem(householdId: number, itemId: number, token: string): Promise<void> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/shopping/${itemId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const data = await safeJson(res).catch(() => ({}));
      throw new Error(data.error || 'Failed to delete item');
    }
  },
};
