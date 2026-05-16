import { useEffect, useState } from 'react';
import { Stack, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';

export default function AuthLayout() {
    const router = useRouter();
    const [checked, setChecked] = useState(false);

    useEffect(() => {
        const checkSession = async () => {
            const token = await AsyncStorage.getItem('token');
            if (token) {
                router.replace('/(onboarding)/household-selector');
            }
            setChecked(true);
        };
        checkSession();
    }, []);

    if (!checked) return null;

    return <Stack screenOptions={{ headerShown: false }} />;
}