export const COMMON_CHORES = [
    { name: 'Vacuum the Floors', icon: 'sparkles-outline',   difficulty: 2, frequency: 'WEEKLY',  timesPerPeriod: 1 },
    { name: 'Do the Dishes',     icon: 'restaurant-outline', difficulty: 1, frequency: 'DAILY',   timesPerPeriod: 1 },
    { name: 'Do the Laundry',    icon: 'shirt-outline',      difficulty: 2, frequency: 'WEEKLY',  timesPerPeriod: 1 },
    { name: 'Take Out Trash',    icon: 'trash-outline',      difficulty: 1, frequency: 'WEEKLY',  timesPerPeriod: 2 },
    { name: 'Buy Groceries',     icon: 'cart-outline',       difficulty: 2, frequency: 'WEEKLY',  timesPerPeriod: 1 },
    { name: 'Clean Bathroom',    icon: 'water-outline',      difficulty: 3, frequency: 'WEEKLY',  timesPerPeriod: 1 },
    { name: 'Clean Kitchen',     icon: 'flame-outline',      difficulty: 2, frequency: 'WEEKLY',  timesPerPeriod: 2 },
    { name: 'Sweep the Floors',  icon: 'leaf-outline',       difficulty: 1, frequency: 'WEEKLY',  timesPerPeriod: 2 },
    { name: 'Clean Windows',     icon: 'scan-outline',       difficulty: 2, frequency: 'MONTHLY', timesPerPeriod: 1 },
    { name: 'Cook a Meal',       icon: 'pizza-outline',      difficulty: 2, frequency: 'DAILY',   timesPerPeriod: 1 },
] as const;

export type CommonChore = typeof COMMON_CHORES[number];
export type CommonChoreName = CommonChore['name'];
