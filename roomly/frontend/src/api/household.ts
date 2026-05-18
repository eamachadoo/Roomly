import { API_CONFIG } from './config';

export class AuthenticationError extends Error {
  constructor(message = 'Session expired. Please log in again.') {
    super(message);
    this.name = 'AuthenticationError';
  }
}

export interface Household {
  id: number;
  name: string;
  type: string;
  manage_groceries: boolean;
  manage_chores: boolean;
  manage_debts: boolean;
  owner_user_id: number;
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