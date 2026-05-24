// frontend/src/api/config.ts

import Constants from 'expo-constants'

// Purpose: automaticaly detect ip for mobile to interact with backend in dev builds

const getBaseUrl = () => {
    const debuggerHost = Constants.expoConfig?.hostUri;
    const address = debuggerHost?.split(':')[0];

    if (!address) {
        console.warn("WARNING: Could not detect host IP. Falling back to localhost.");
        return 'http://localhost:8080/api/v1';
    }

    return `http://${address}:8080/api/v1`;
};

export const API_CONFIG = {
  BASE_URL: getBaseUrl(),
  ENDPOINTS: {
    LOGIN: '/login',
    REGISTER: '/register',
    ME: '/me',
    UPDATE_ACCOUNT: '/account',
    DELETE_ACCOUNT: '/account',
    CREATE_HOUSEHOLD: '/households',
    JOIN_BY_CODE: '/households/join',
  },
};