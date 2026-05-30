import { API_CONFIG } from './config';

export class AuthenticationError extends Error {
  constructor(message = 'Session expired. Please log in again.') {
    super(message);
    this.name = 'AuthenticationError';
  }
}

export interface HouseholdMember {
  id: number;
  name: string;
  email: string;
  phone: string;
}

export interface Household {
  id: number;
  name: string;
  type: string;
  manage_groceries: boolean;
  manage_chores: boolean;
  manage_debts: boolean;
  owner_user_id: number;
  members: HouseholdMember[];
  created_at?: string;
  location?: string;
}

export interface CreateHouseholdResponse {
  household: Household;
}

export const householdApi = {
  async getHousehold(householdId: number, token: string): Promise<Household> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401 || res.status === 403) throw new AuthenticationError();
    if (!res.ok) throw new Error('Failed to fetch household');
    const data = await res.json();
    return data.household;
  },

  async getUserHouseholds(token: string): Promise<Household[]> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401 || res.status === 403) throw new AuthenticationError();
    if (!res.ok) throw new Error('Failed to fetch households');
    const data = await res.json();
    return data.households ?? [];
  },

  async generateInviteCode(householdId: number, token: string): Promise<{ code: string; expires_at: number }> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/invite-code`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401 || res.status === 403) throw new AuthenticationError();
    if (!res.ok) throw new Error('Failed to generate invite code');
    return res.json();
  },

  async joinByCode(code: string, token: string): Promise<{ household: Household }> {
    const res = await fetch(`${API_CONFIG.BASE_URL}${API_CONFIG.ENDPOINTS.JOIN_BY_CODE}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ code }),
    });
    const data = await res.json();
    if (res.status === 401 || res.status === 403) throw new AuthenticationError();
    if (!res.ok) throw new Error(data.error || 'Invalid or expired code');
    return data;
  },

  async renameHousehold(householdId: number, name: string, token: string): Promise<Household> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name }),
    });
    if (res.status === 401 || res.status === 403) throw new AuthenticationError();
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to rename household');
    return data.household;
  },

  async removeMember(householdId: number, userId: number, token: string): Promise<void> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/members/${userId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401 || res.status === 403) throw new AuthenticationError();
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Failed to remove member');
    }
  },

  async createHousehold(name: string, type: string, manage_groceries: boolean, manage_chores: boolean, manage_debts: boolean, token: string): Promise<CreateHouseholdResponse> {
    const res = await fetch(`${API_CONFIG.BASE_URL}${API_CONFIG.ENDPOINTS.CREATE_HOUSEHOLD}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ name, type, manage_groceries, manage_chores, manage_debts }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to create household');
    return data;
  },
};