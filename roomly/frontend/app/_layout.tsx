import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '../src/api/auth';
import { householdApi } from '../src/api/household';
import { HouseholdProvider, useHousehold } from '../src/context/HouseholdContext';
import { useEffect, useState } from 'react';
import { Stack } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { Colors } from '../src/constants/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <HouseholdProvider>
      <RootLayoutInner />
    </HouseholdProvider>
  );
}

function RootLayoutInner() {
  const { setFocusedHousehold } = useHousehold();

  const [loaded, error] = useFonts({
    'Sifonn': require('../assets/fonts/Sifonn.otf'),
  });

  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [hasHousehold, setHasHousehold] = useState(false);

  useEffect(() => {
    const checkUserStatus = async () => {
      try {
        const token = await AsyncStorage.getItem('token');
        console.log('[AUTH] token in storage:', token ? 'present' : 'null');

        if (!token) {
          console.log('[AUTH] no token -> unauthenticated');
          setIsAuthenticated(false);
          return;
        }

        const me = await api.verifyToken(token);
        console.log('[AUTH] token valid, user:', me);
        setIsAuthenticated(true);

        const householdId = await AsyncStorage.getItem('focused_household_id');
        console.log('[AUTH] focused_household_id in storage:', householdId);

        if (householdId) {
          const household = await householdApi.getHousehold(Number(householdId), token);
          console.log('[AUTH] household restored:', household.name);
          setFocusedHousehold(household);
          setHasHousehold(true);
        } else {
          console.log('[AUTH] no household -> onboarding');
          setHasHousehold(false);
        }
      } catch (e) {
        console.log('[AUTH] check failed:', e);
        await AsyncStorage.removeItem('token');
        await AsyncStorage.removeItem('user');
        await AsyncStorage.removeItem('focused_household_id');
        setIsAuthenticated(false);
      } finally {
        setIsCheckingAuth(false);
      }
    };
    checkUserStatus();
  }, [setFocusedHousehold]);

  useEffect(() => {
    if (loaded || error) {
      SplashScreen.hideAsync();
    }
  }, [loaded, error]);

  if ((!loaded && !error) || isCheckingAuth) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.background_light }}>
        <ActivityIndicator size="large" color={Colors.tint_dark} />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      {!isAuthenticated ? (
        // STATE 1: User is not logged in -> Only show Auth Flow (Login/Register)
        <Stack.Screen name="(auth)" />
      ) : !hasHousehold ? (
        // STATE 2: User logged in but no household -> Send to Household Selector
        <Stack.Screen name="(onboarding)/household-selector" />
      ) : (
        // STATE 3: User logged in + Has Household -> Send to Main App
        <Stack.Screen name="(tabs)" />
      )}
    </Stack>
  );
}