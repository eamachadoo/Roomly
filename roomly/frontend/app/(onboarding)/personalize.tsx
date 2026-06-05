import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Colors } from '../../src/constants/theme';
import { AuthStyles } from '../../src/styles/AuthStyles';
import AlertModal from '../../src/components/AlertModal';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '../../src/api/auth';
import { useAuth } from '../../src/context/AuthContext';
import { INPUT_LIMITS, validatePersonName } from '../../src/utils/validation';

export default function PersonalizeScreen() {
    const router = useRouter();
    const { setAuthState } = useAuth();
    const [name, setName] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [showErrors, setShowErrors] = useState(false);
    const [isNameFocused, setIsNameFocused] = useState(false);
    const [alert, setAlert] = useState({ visible: false, title: '', message: '' });

    const nameError = showErrors ? validatePersonName(name).error : undefined;

    const handleContinue = async () => {
        const validatedName = validatePersonName(name);

        if (validatedName.value !== name) {
            setName(validatedName.value);
        }

        if (validatedName.error) {
            setShowErrors(true);
            setAlert({
                visible: true,
                title: validatedName.value ? 'Invalid Name' : 'Name Required',
                message: validatedName.error,
            });
            return;
        }
        setShowErrors(false);

        const token = await AsyncStorage.getItem('token');
        if (!token) {
            router.replace('/(auth)/login');
            return;
        }

        setIsLoading(true);
        try {
            const stored = await AsyncStorage.getItem('user');
            const existingPhone = stored ? (JSON.parse(stored).phone ?? '') : '';
            await api.updateAccount(validatedName.value, existingPhone, token);
            if (stored) {
                const u = JSON.parse(stored);
                await AsyncStorage.setItem('user', JSON.stringify({ ...u, name: validatedName.value }));
            }
            setAuthState({ hasName: true });
            router.replace('/(onboarding)/preferences');
        } catch (err: any) {
            setAlert({ visible: true, title: 'Failed to Save', message: err.message });
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <View style={styles.container}>
            <Text style={AuthStyles.title}>Personalize Profile</Text>

            <View style={AuthStyles.blankSeperator} />
            <View style={AuthStyles.lineSeperator} />
            <View style={AuthStyles.blankSeperator} />

            <View style={styles.avatarWrapper}>
                <View style={styles.avatarContainer}>
                    <Ionicons name="person" size={70} color={Colors.background_light} />
                    <View style={styles.cameraBadge}>
                        <Ionicons name="camera" size={15} color="#ffffff" />
                    </View>
                </View>
                <Text style={styles.avatarLabel}>Profile Photo</Text>
            </View>

            <View style={AuthStyles.blankSeperator} />

            <View style={styles.inputCard}>
                <View style={AuthStyles.inputGroup}>
                    <Text style={AuthStyles.label}>Name</Text>
                    <TextInput
                        style={[styles.input, nameError ? { borderColor: Colors.error } : null]}
                        placeholder={isNameFocused ? '' : 'Enter your name'}
                        placeholderTextColor={Colors.tabIconDefault}
                        value={name}
                        onChangeText={setName}
                        onFocus={() => setIsNameFocused(true)}
                        onBlur={() => setIsNameFocused(false)}
                        autoCapitalize="words"
                        autoCorrect={false}
                        maxLength={INPUT_LIMITS.nameMax}
                    />
                    {nameError && <Text style={AuthStyles.fieldError}>{nameError}</Text>}
                </View>
            </View>

            <View style={AuthStyles.blankSeperator} />

            <TouchableOpacity
                style={[AuthStyles.loginButton, (!name.trim() || isLoading) && styles.disabled]}
                onPress={handleContinue}
                activeOpacity={0.8}
                disabled={isLoading}
            >
                {isLoading
                    ? <ActivityIndicator color="#fff" />
                    : <Text style={AuthStyles.loginButtonText}>Continue</Text>
                }
            </TouchableOpacity>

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
        backgroundColor: Colors.background_light,
        paddingHorizontal: 40,
        justifyContent: 'center',
        alignItems: 'center',
    },
    avatarWrapper: {
        alignItems: 'center',
    },
    avatarContainer: {
        width: 120,
        height: 120,
        borderRadius: 60,
        backgroundColor: Colors.tint_dark,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.12,
        shadowRadius: 6,
        elevation: 4,
    },
    cameraBadge: {
        position: 'absolute',
        bottom: 4,
        right: 4,
        backgroundColor: Colors.text,
        width: 32,
        height: 32,
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 2.5,
        borderColor: Colors.background_light,
    },
    avatarLabel: {
        marginTop: 10,
        fontSize: 13,
        color: Colors.tabIconDefault,
        fontWeight: '600',
        letterSpacing: 0.3,
    },
    inputCard: {
        width: '100%',
        backgroundColor: Colors.background,
        borderRadius: 16,
        padding: 12,
    },
    input: {
        width: '100%',
        height: 50,
        backgroundColor: Colors.background_light,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: 'transparent',
        paddingHorizontal: 15,
        fontSize: 14,
        color: Colors.text,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 3,
        elevation: 1,
    },
    disabled: {
        opacity: 0.5,
    },
});
