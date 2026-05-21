import { API_CONFIG } from './config';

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
};
