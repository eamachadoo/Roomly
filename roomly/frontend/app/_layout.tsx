import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '../src/api/auth';
import { householdApi } from '../src/api/household';
import { HouseholdProvider, useHousehold } from '../src/context/HouseholdContext';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import { useEffect, useState } from 'react';
import { Stack } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Colors } from '../src/constants/theme';
import KeyboardDismissView from '../src/components/KeyboardDismissView';
import IntroVideo from '../src/components/IntroVideo';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <HouseholdProvider>
            <RootLayoutInner />
          </HouseholdProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function RootLayoutInner() {
  const { setFocusedHousehold, setAllHouseholds } = useHousehold();
  const { isAuthenticated, hasName, hasPreferences, hasHousehold, setAuthState } = useAuth();

  const [loaded, error] = useFonts({
    'Sifonn': require('../assets/fonts/Sifonn.otf'),
  });

  const [showIntro, setShowIntro] = useState(true);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);

  useEffect(() => {
    const checkUserStatus = async () => {
      try {
        const token = await AsyncStorage.getItem('token');
        console.log('[AUTH] token in storage:', token ? 'present' : 'null');

        if (!token) {
          console.log('[AUTH] no token -> unauthenticated');
          return;
        }

        const me = await api.verifyToken(token);
        console.log('[AUTH] token valid, user:', me);
        const userHasName = !!me.name?.trim();

        const householdId = await AsyncStorage.getItem('focused_household_id');
        console.log('[AUTH] focused_household_id in storage:', householdId);

        const prefsDone = (await AsyncStorage.getItem('preferences_done')) === 'true';

        if (householdId) {
          const [household, allHouseholds] = await Promise.all([
            householdApi.getHousehold(Number(householdId), token),
            householdApi.getUserHouseholds(token),
          ]);
          console.log('[AUTH] household restored:', household.name);
          setFocusedHousehold(household);
          setAllHouseholds(allHouseholds);
          setAuthState({ isAuthenticated: true, hasName: userHasName, hasPreferences: true, hasHousehold: true });
        } else {
          console.log('[AUTH] no household -> onboarding');
          setAuthState({ isAuthenticated: true, hasName: userHasName, hasPreferences: prefsDone, hasHousehold: false });
        }
      } catch (e) {
        console.log('[AUTH] check failed:', e);
        await AsyncStorage.removeItem('token');
        await AsyncStorage.removeItem('user');
        await AsyncStorage.removeItem('focused_household_id');
      } finally {
        setIsCheckingAuth(false);
      }
    };
    checkUserStatus();
  }, [setFocusedHousehold, setAllHouseholds, setAuthState]);

  useEffect(() => {
    if (loaded || error) {
      SplashScreen.hideAsync();
    }
  }, [loaded, error]);

  if (showIntro) {
    return <IntroVideo onFinish={() => setShowIntro(false)} />;
  }

  if ((!loaded && !error) || isCheckingAuth) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.background_light }}>
        <ActivityIndicator size="large" color={Colors.tint_dark} />
      </View>
    );
  }

  return (
    <KeyboardDismissView>
      <Stack screenOptions={{ headerShown: false }}>
        {!isAuthenticated ? (
          // STATE 1: Not logged in -> Auth flow
          <Stack.Screen name="(auth)" />
        ) : !hasName ? (
          // STATE 2: Logged in but no name -> Personalize
          <Stack.Screen name="(onboarding)/personalize" />
        ) : !hasPreferences ? (
          // STATE 3: Has name but hasn't done preferences -> Preferences flow
          <Stack.Screen name="(onboarding)/preferences" />
        ) : !hasHousehold ? (
          // STATE 4: Has preferences but no household -> Household selector
          <Stack.Screen name="(onboarding)/household-selector" />
        ) : (
          // STATE 5: Fully set up -> Main app
          <Stack.Screen name="(tabs)" />
        )}
      </Stack>
    </KeyboardDismissView>
  );
}
