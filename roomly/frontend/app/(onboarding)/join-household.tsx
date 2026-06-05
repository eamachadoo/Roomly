import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Colors, Fonts } from '../../src/constants/theme';
import { AuthStyles } from '../../src/styles/AuthStyles';
import { Ionicons } from '@expo/vector-icons';
import AlertModal from '../../src/components/AlertModal';
import { householdApi } from '../../src/api/household';
import { choreApi } from '../../src/api/chore';
import { useHousehold } from '../../src/context/HouseholdContext';
import { useAuth } from '../../src/context/AuthContext';
import { INPUT_LIMITS, validateHouseholdCode } from '../../src/utils/validation';

function getToday(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getCurrentWeek(): string {
    const now = new Date();
    const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    const day = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - day);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
    return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export default function JoinHousehold() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { setFocusedHousehold } = useHousehold();
    const { setAuthState } = useAuth();
    const [code, setCode] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [showErrors, setShowErrors] = useState(false);
    const [isCodeFocused, setIsCodeFocused] = useState(false);
    const [alert, setAlert] = useState({ visible: false, title: '', message: '' });

    const codeError = showErrors ? validateHouseholdCode(code).error : undefined;

    const handleRequestJoin = async () => {
        const validatedCode = validateHouseholdCode(code);

        if (validatedCode.value !== code) {
            setCode(validatedCode.value);
        }
        if (validatedCode.error) {
            setShowErrors(true);
            setAlert({ visible: true, title: 'Failed to Join', message: validatedCode.error });
            return;
        }
        setShowErrors(false);

        setIsLoading(true);
        try {
            const token = await AsyncStorage.getItem('token');
            if (!token) throw new Error('Not authenticated');
            const { household } = await householdApi.joinByCode(validatedCode.value, token);
            await AsyncStorage.setItem('focused_household_id', String(household.id));
            await AsyncStorage.setItem(`household_access_date_${household.id}`, getToday());
            setFocusedHousehold(household);
            setAuthState({ hasHousehold: true });
            choreApi.generateSchedule(household.id, getCurrentWeek(), token).catch(() => {});
            router.replace('/(tabs)/home');
        } catch (err: any) {
            setAlert({ visible: true, title: 'Failed to join', message: err.message });
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <View style={styles.container}>
            <View style={[styles.topSection, { paddingTop: insets.top + 10 }]}>
                <TouchableOpacity style={styles.backButton} onPress={() => router.back()} activeOpacity={0.8}>
                    <Ionicons name="chevron-back" size={25} color={Colors.background_light} />
                </TouchableOpacity>
                <Text style={styles.title}>Join a Household</Text>
            </View>

            <View style={styles.body}>
                <View style={AuthStyles.inputGroup}>
                    <Text style={AuthStyles.label}>Household Code</Text>
                    <TextInput
                        style={[AuthStyles.input, codeError ? { borderColor: Colors.error } : null]}
                        placeholder={isCodeFocused ? '' : 'Enter code...'}
                        value={code}
                        onChangeText={setCode}
                        onFocus={() => setIsCodeFocused(true)}
                        onBlur={() => setIsCodeFocused(false)}
                        autoCapitalize="characters"
                        autoCorrect={false}
                        maxLength={INPUT_LIMITS.householdCodeMax}
                    />
                    {codeError && <Text style={AuthStyles.fieldError}>{codeError}</Text>}
                </View>

                <View style={AuthStyles.blankSeperator} />

                <TouchableOpacity
                    style={AuthStyles.loginButton}
                    onPress={handleRequestJoin}
                    activeOpacity={0.8}
                    disabled={isLoading}
                >
                    {isLoading
                        ? <ActivityIndicator color="#fff" />
                        : <Text style={AuthStyles.loginButtonText}>Join</Text>
                    }
                </TouchableOpacity>
            </View>

            <View style={styles.bottomSpacer} />
            <AlertModal
                visible={alert.visible}
                title={alert.title}
                message={alert.message}
                onClose={() => setAlert({ ...alert, visible: false })}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        flexDirection: 'column',
        backgroundColor: Colors.background_light,
    },
    topSection: {
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: Colors.tint_dark,
        padding: 10,
    },
    backButton: {
        position: 'absolute',
        left: 20,
        bottom: 13,
        zIndex: 10,
    },
    title: {
        fontSize: 25,
        color: Colors.background_light,
        fontFamily: Fonts.sifonn,
        textAlign: 'center',
    },
    body: {
        flex: 1,
        width: '100%',
        padding: 40,
        marginTop: 20,
        justifyContent: 'center',
        alignItems: 'center',
    },
    bottomSpacer: {
        flex: 0.15,
    },
});
