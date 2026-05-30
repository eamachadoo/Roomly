import { API_CONFIG } from './config';

export interface Balance {
  user_id: number;
  amount: number;
}

export interface Debt {
  from_user_id: number;
  to_user_id: number;
  amount: number;
}

// positive amount = they owe me, negative = I owe them
export interface PairBalance {
  other_user_id: number;
  amount: number;
}

export interface PairExpenseDetail {
  expense_id: number;
  description: string;
  date: string;
  amount: number;
  direction: string; // "owed_to_me" | "i_owe"
}

async function safeJson(res: Response): Promise<any> {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Server returned non-JSON response (HTTP ${res.status}): ${text.slice(0, 120)}`);
  }
}

export const financeApi = {
  async logExpense(
    householdId: number,
    paidByUserId: number,
    amount: number,
    description: string,
    splitAmongUserIds: number[],
    token: string,
  ): Promise<void> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/expenses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        paid_by_user_id: paidByUserId,
        amount,
        description,
        date: new Date().toISOString().split('T')[0],
        split_among_user_ids: splitAmongUserIds,
      }),
    });
    if (!res.ok) {
      const data = await safeJson(res).catch(() => ({}));
      throw new Error(data.error || `Failed to log expense (HTTP ${res.status})`);
    }
  },

  async getBalance(householdId: number, token: string): Promise<Balance[]> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/expenses/balances`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await safeJson(res);
    if (!res.ok) throw new Error(data.error || 'Failed to fetch balance');
    return data.balances ?? [];
  },

  async getBreakdown(householdId: number, otherUserId: number, token: string): Promise<PairExpenseDetail[]> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/expenses/balances/with/${otherUserId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await safeJson(res);
    if (!res.ok) throw new Error(data.error || 'Failed to fetch breakdown');
    return data.items ?? [];
  },

  async getPairwiseBalances(householdId: number, token: string): Promise<PairBalance[]> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/expenses/balances/pair-wise`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await safeJson(res);
    if (!res.ok) throw new Error(data.error || 'Failed to fetch balances');
    return data.balances ?? [];
  },

  async getDebts(householdId: number, token: string): Promise<Debt[]> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/expenses/balances/pair-wise`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await safeJson(res);
    if (!res.ok) throw new Error(data.error || 'Failed to fetch debts');
    const balances: { other_user_id: number; amount: number }[] = data.balances ?? [];
    return balances
      .filter(b => b.amount < -0.001)
      .map(b => ({ from_user_id: 0, to_user_id: b.other_user_id, amount: Math.abs(b.amount) }));
  },

  async remindDebtor(householdId: number, debtorUserId: number, token: string): Promise<void> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/expenses/remind/${debtorUserId}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const data = await safeJson(res).catch(() => ({}));
      throw new Error(data.error || 'Failed to send reminder');
    }
  },

  async settleDebt(
    householdId: number,
    toUserId: number,
    amount: number,
    token: string,
  ): Promise<void> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/expenses/settle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        to_user_id: toUserId,
        amount: Math.round(amount * 100) / 100,
      }),
    });
    if (!res.ok) {
      const data = await safeJson(res).catch(() => ({}));
      throw new Error(data.error || `Failed to settle debt (HTTP ${res.status})`);
    }
  },
};
