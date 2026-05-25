import React, { createContext, useCallback, useContext, useState } from 'react';

interface AuthState {
  isAuthenticated: boolean;
  hasName: boolean;
  hasPreferences: boolean;
  hasHousehold: boolean;
}

interface AuthContextValue extends AuthState {
  setAuthState: (partial: Partial<AuthState>) => void;
}

const AuthContext = createContext<AuthContextValue>({
  isAuthenticated: false,
  hasName: false,
  hasPreferences: false,
  hasHousehold: false,
  setAuthState: () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    isAuthenticated: false,
    hasName: false,
    hasPreferences: false,
    hasHousehold: false,
  });

  const setAuthState = useCallback((partial: Partial<AuthState>) => {
    setState(prev => ({ ...prev, ...partial }));
  }, []);

  return (
    <AuthContext.Provider value={{ ...state, setAuthState }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
