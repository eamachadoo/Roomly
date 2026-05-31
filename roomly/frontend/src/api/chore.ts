import { API_CONFIG } from './config';

export interface Chore {
  id: number;
  name: string;
  description: string;
  difficulty: number;
  frequency: string;
  times_per_period: number;
  duration_minutes: number; // 0 = unknown; populated after first completion feedback
  icon: string; // asset name e.g. "cleaning_icon"
}

export interface ChoreAssignment {
  id: number;
  chore_id: number;
  assigned_to_user_id: number;
  week: string;
  completed: boolean;
  day?: string;
}

export interface FairnessScore {
  user_id: number;
  name: string;
  completed_duration: number; // total minutes of completed chores
  completed_count: number;
  share: number;       // member's share of total completed duration (0..1)
  fair_share: number;  // 1/N
  ratio: number;       // share / fair_share; 1.0 = exactly fair
}

export interface FairnessReport {
  household_id: number;
  since_day: string;
  days: number;
  total_duration: number; // total minutes across all members
  scores: FairnessScore[];
}

// Safely parse a response: reads text first so a plain-text error body (e.g.
// Gin's "404 page not found") never crashes the JSON parser.
async function safeJson(res: Response): Promise<any> {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    // Surface the raw body as a thrown error so callers see something useful.
    throw new Error(`Server returned non-JSON response (HTTP ${res.status}): ${text.slice(0, 120)}`);
  }
}

export const choreApi = {
  async createChore(householdId: number, name: string, difficulty: number, token: string, description = '', frequency = 'WEEKLY', timesPerPeriod = 1, icon = 'cleaning_icon'): Promise<Chore> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/chores`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name, description, difficulty, frequency, times_per_period: timesPerPeriod, icon }),
    });
    const data = await safeJson(res);
    if (!res.ok) throw new Error(data.error || 'Failed to create chore');
    return data.chore;
  },

  async getHouseholdChores(householdId: number, token: string): Promise<Chore[]> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/chores`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await safeJson(res);
    if (!res.ok) throw new Error(data.error || 'Failed to fetch chores');
    return data.chores ?? [];
  },

  async updateChore(householdId: number, choreId: number, name: string, difficulty: number, token: string, description = '', frequency = 'WEEKLY', timesPerPeriod = 1, icon = 'cleaning_icon'): Promise<Chore> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/chores/${choreId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name, description, difficulty, frequency, times_per_period: timesPerPeriod, icon }),
    });
    const data = await safeJson(res);
    if (!res.ok) throw new Error(data.error || 'Failed to update chore');
    return data.chore;
  },

  async deleteChore(householdId: number, choreId: number, token: string): Promise<void> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/chores/${choreId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const data = await safeJson(res).catch(() => ({}));
      throw new Error(data.error || 'Failed to delete chore');
    }
  },

  async getSchedule(householdId: number, week: string, token: string): Promise<ChoreAssignment[]> {
    const res = await fetch(
      `${API_CONFIG.BASE_URL}/households/${householdId}/chores/schedule?week=${encodeURIComponent(week)}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    const data = await safeJson(res);
    if (!res.ok) throw new Error(data.error || 'Failed to fetch schedule');
    return data.assignments ?? [];
  },

  async generateSchedule(householdId: number, week: string, token: string): Promise<ChoreAssignment[]> {
    const res = await fetch(
      `${API_CONFIG.BASE_URL}/households/${householdId}/chores/schedule/generate?week=${encodeURIComponent(week)}`,
      { method: 'POST', headers: { Authorization: `Bearer ${token}` } },
    );
    const data = await safeJson(res);
    if (!res.ok) throw new Error(data.error || 'Failed to generate schedule');
    return data.assignments ?? [];
  },

  async completeAssignment(householdId: number, assignmentId: number, token: string): Promise<void> {
    const res = await fetch(
      `${API_CONFIG.BASE_URL}/households/${householdId}/chores/assignments/${assignmentId}/complete`,
      { method: 'POST', headers: { Authorization: `Bearer ${token}` } },
    );
    if (!res.ok) {
      const data = await safeJson(res).catch(() => ({}));
      throw new Error(data.error || 'Failed to complete assignment');
    }
  },

  async uncompleteAssignment(householdId: number, assignmentId: number, token: string): Promise<void> {
    const res = await fetch(
      `${API_CONFIG.BASE_URL}/households/${householdId}/chores/assignments/${assignmentId}/uncomplete`,
      { method: 'POST', headers: { Authorization: `Bearer ${token}` } },
    );
    if (!res.ok) {
      const data = await safeJson(res).catch(() => ({}));
      throw new Error(data.error || 'Failed to uncomplete assignment');
    }
  },

  async submitFeedback(householdId: number, choreId: number, rating: -1 | 1, durationMinutes: number, token: string): Promise<void> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/households/${householdId}/chores/${choreId}/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ rating, duration_minutes: durationMinutes }),
    });
    if (!res.ok) {
      const data = await safeJson(res).catch(() => ({}));
      throw new Error(data.error || 'Failed to submit feedback');
    }
  },

  async getMySchedule(token: string): Promise<Record<string, number[]>> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/me/schedule`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return {};
    const data = await safeJson(res).catch(() => ({}));
    return data.free_slots ?? {};
  },

  async setMySchedule(freeSlots: Record<string, number[]>, token: string): Promise<void> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/me/schedule`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ free_slots: freeSlots }),
    });
    if (!res.ok) {
      const data = await safeJson(res).catch(() => ({}));
      throw new Error(data.error || 'Failed to save schedule');
    }
  },

  async getFairnessScores(householdId: number, token: string, days = 28): Promise<FairnessReport> {
    const res = await fetch(
      `${API_CONFIG.BASE_URL}/households/${householdId}/fairness?days=${days}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    const data = await safeJson(res);
    if (!res.ok) throw new Error(data.error || 'Failed to fetch fairness scores');
    return {
      household_id: data.household_id,
      since_day: data.since_day,
      days: data.days,
      total_duration: data.total_duration ?? 0,
      scores: data.scores ?? [],
    };
  },
};
