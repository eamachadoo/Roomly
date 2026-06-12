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

export interface ExpenseShare {
  user_id: number;
  amount: number;
  paid_amount: number;
  paid: boolean;
}

export interface Expense {
  id: number;
  household_id: number;
  paid_by_user_id: number;
  amount: number;
  description: string;
  date: string;
}

export interface ExpenseDetail {
  expense: Expense;
  shares: ExpenseShare[];
  fully_paid: boolean;
}

export interface RentStatus {
  household_id: number;
  amount: number;
  due_day: number;
  period: string;
  paid: boolean;
}

async function safeJson(res: Response): Promise<any> {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Server returned non-JSON response (HTTP ${res.status}): ${text.slice(0, 120)}`);
  }
}

const n = (v: unknown): number => (v === undefined || v === null || v === '' ? 0 : Number(v));

function normalizeExpenseDetail(d: any): ExpenseDetail {
  const exp = d.expense ?? d;
  return {
    expense: {
      id: exp.id,
      household_id: exp.household_id,
      paid_by_user_id: exp.paid_by_user_id,
      amount: n(exp.amount),
      description: exp.description ?? '',
      date: exp.date ?? '',
    },
    shares: (d.shares ?? []).map((s: any) => ({
      user_id: s.user_id,
      amount: n(s.amount),
      paid_amount: n(s.paid_amount),
      paid: s.paid ?? false,
    })),
    fully_paid: d.fully_paid ?? false,
  };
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

  async getExpenses(householdId: number, token: string): Promise<ExpenseDetail[]> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/expenses`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await safeJson(res);
    if (!res.ok) throw new Error(data.error || 'Failed to fetch expenses');
    return (data.expenses ?? []).map(normalizeExpenseDetail);
  },

  async payExpense(householdId: number, expenseId: number, token: string): Promise<void> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/expenses/${expenseId}/pay`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const data = await safeJson(res).catch(() => ({}));
      throw new Error(data.error || 'Failed to pay expense');
    }
  },

  async deleteExpense(householdId: number, expenseId: number, token: string): Promise<void> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/expenses/${expenseId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const data = await safeJson(res).catch(() => ({}));
      throw new Error(data.error || 'Failed to remove expense');
    }
  },

  async getBalance(householdId: number, token: string): Promise<Balance[]> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/expenses/balances`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await safeJson(res);
    if (!res.ok) throw new Error(data.error || 'Failed to fetch balance');
    return (data.balances ?? []).map((b: any) => ({ user_id: b.user_id, amount: n(b.amount) }));
  },

  async getBreakdown(householdId: number, otherUserId: number, token: string): Promise<PairExpenseDetail[]> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/expenses/balances/with/${otherUserId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await safeJson(res);
    if (!res.ok) throw new Error(data.error || 'Failed to fetch breakdown');
    return (data.items ?? []).map((i: any) => ({ ...i, amount: n(i.amount) }));
  },

  async getPairwiseBalances(householdId: number, token: string): Promise<PairBalance[]> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/expenses/balances/pair-wise`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await safeJson(res);
    if (!res.ok) throw new Error(data.error || 'Failed to fetch balances');
    return (data.balances ?? []).map((b: any) => ({ other_user_id: b.other_user_id, amount: n(b.amount) }));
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

  async getRentStatus(householdId: number, token: string): Promise<RentStatus> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/rent`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await safeJson(res);
    if (!res.ok) throw new Error(data.error || 'Failed to fetch rent');
    return data.rent;
  },

  async setRentAmount(householdId: number, amount: number, token: string): Promise<RentStatus> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/rent`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ amount: Math.round(amount * 100) / 100 }),
    });
    const data = await safeJson(res);
    if (!res.ok) throw new Error(data.error || 'Failed to update rent');
    return data.rent;
  },

  async markRentPaid(householdId: number, token: string): Promise<void> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/rent/pay`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const data = await safeJson(res).catch(() => ({}));
      throw new Error(data.error || 'Failed to mark rent as paid');
    }
  },
};
