import { API_CONFIG } from './config';

export interface Chore {
  id: number;
  name: string;
  description: string;
  difficulty: number;
}

export const choreApi = {
  async createChore(householdId: number, name: string, difficulty: number, token: string, description = ''): Promise<Chore> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/chores`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name, description, difficulty }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to create chore');
    return data.chore;
  },

  async getHouseholdChores(householdId: number, token: string): Promise<Chore[]> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/chores`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to fetch chores');
    return data.chores ?? [];
  },

  async updateChore(householdId: number, choreId: number, name: string, difficulty: number, token: string, description = ''): Promise<Chore> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/chores/${choreId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name, description, difficulty }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update chore');
    return data.chore;
  },

  async deleteChore(householdId: number, choreId: number, token: string): Promise<void> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/chores/${choreId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Failed to delete chore');
    }
  },
};
