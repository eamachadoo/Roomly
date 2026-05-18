import React, { createContext, useContext, useState } from 'react';

export interface FocusedHousehold {
  id: number;
  name: string;
  type: string;
  manage_groceries: boolean;
  manage_chores: boolean;
  manage_debts: boolean;
}

interface HouseholdContextValue {
  focusedHousehold: FocusedHousehold | null;
  setFocusedHousehold: (h: FocusedHousehold | null) => void;
}

const HouseholdContext = createContext<HouseholdContextValue>({
  focusedHousehold: null,
  setFocusedHousehold: () => {},
});

export function HouseholdProvider({ children }: { children: React.ReactNode }) {
  const [focusedHousehold, setFocusedHousehold] = useState<FocusedHousehold | null>(null);

  return (
    <HouseholdContext.Provider value={{ focusedHousehold, setFocusedHousehold }}>
      {children}
    </HouseholdContext.Provider>
  );
}

export function useHousehold() {
  return useContext(HouseholdContext);
}
