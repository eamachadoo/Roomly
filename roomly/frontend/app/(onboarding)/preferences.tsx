import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { Colors, Fonts } from '../../src/constants/theme';
import { AuthStyles } from '../../src/styles/AuthStyles';
import { useAuth } from '../../src/context/AuthContext';

export default function PreferencesScreen() {
    const { setAuthState } = useAuth();
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const [name, setName] = useState('');

    useEffect(() => {
        AsyncStorage.getItem('user').then(raw => {
            if (raw) setName(JSON.parse(raw).name ?? '');
        });
        AsyncStorage.removeItem('preferences_done');
    }, []);

    const markDone = () => {
        router.push('/(onboarding)/preferences-tasks');
    };

    const handleSkip = async () => {
        await AsyncStorage.setItem('preferences_done', 'true');
        setAuthState({ hasPreferences: true });
        router.replace('/(onboarding)/household-selector');
    };

    return (
        <View style={[styles.container, { paddingTop: insets.top + 40 }]}>
            <View style={styles.top}>
                <Text style={styles.hello}>Hello{name ? `, ${name}` : ''}!</Text>
                <View style={AuthStyles.lineSeperator} />
            </View>

            <View style={styles.middle}>
                <View style={styles.card}>
                    <Text style={styles.hook}>Before you dive in, let&apos;s make Roomly feel like home.</Text>
                    <View style={styles.divider} />
                    <Text style={styles.body}>
                        A quick preference setup helps us tailor your experience — from task suggestions
                        to how you connect with your housemates.
                    </Text>
                </View>

                <TouchableOpacity style={AuthStyles.loginButton} onPress={markDone} activeOpacity={0.8}>
                    <Text style={AuthStyles.loginButtonText}>Let&apos;s go!</Text>
                </TouchableOpacity>

                <View style={AuthStyles.createAccountContainer}>
                    <TouchableOpacity onPress={handleSkip}>
                        <Text style={AuthStyles.createAccountLink}>Skip for now</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: Colors.background_light,
        paddingHorizontal: 40,
        paddingBottom: 40,
    },
    top: {
        gap: 24,
    },
    middle: {
        flex: 1,
        justifyContent: 'center',
        paddingBottom: 120,
        gap: 24,
    },
    hello: {
        fontFamily: Fonts.sifonn,
        fontSize: 36,
        color: Colors.tint_dark,
    },
    card: {
        backgroundColor: Colors.background,
        borderRadius: 16,
        padding: 20,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.06,
        shadowRadius: 6,
        elevation: 2,
    },
    hook: {
        fontSize: 16,
        fontWeight: '600',
        color: Colors.tint_dark,
        lineHeight: 24,
        marginBottom: 0,
    },
    divider: {
        height: 1,
        backgroundColor: Colors.tabIconDefault,
        opacity: 0.2,
        marginVertical: 12,
    },
    body: {
        fontSize: 15,
        color: Colors.text,
        lineHeight: 23,
    },
});
