import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Colors, Fonts } from '../../src/constants/theme';
import { AuthStyles } from '../../src/styles/AuthStyles';
import AlertModal from '../../src/components/AlertModal';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '../../src/api/auth';
import { useAuth } from '../../src/context/AuthContext';

export default function PersonalizeScreen() {
    const router = useRouter();
    const { setAuthState } = useAuth();
    const [name, setName] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [alert, setAlert] = useState({ visible: false, title: '', message: '' });

    const handleContinue = async () => {
        if (!name.trim()) {
            setAlert({
                visible: true,
                title: 'Name Required',
                message: 'Please enter your name to personalize your account profile.',
            });
            return;
        }

        const token = await AsyncStorage.getItem('token');
        if (!token) {
            router.replace('/(auth)/login');
            return;
        }

        setIsLoading(true);
        try {
            const stored = await AsyncStorage.getItem('user');
            const existingPhone = stored ? (JSON.parse(stored).phone ?? '') : '';
            await api.updateAccount(name.trim(), existingPhone, token);
            if (stored) {
                const u = JSON.parse(stored);
                await AsyncStorage.setItem('user', JSON.stringify({ ...u, name: name.trim() }));
            }
            setAuthState({ hasName: true });
            router.replace('/(onboarding)/household-selector');
        } catch (err: any) {
            setAlert({ visible: true, title: 'Failed to Save', message: err.message });
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <View style={styles.container}>
            {/* Header Text */}
            <Text style={AuthStyles.title}>Personalize Profile</Text>

            <View style={AuthStyles.blankSeperator} />
            <View style={AuthStyles.lineSeperator} />
            <View style={AuthStyles.blankSeperator} />

            {/* Avatar Section (Placeholder layout set up for future image selection updates) */}
            <View style={styles.avatarWrapper}>
                <View style={styles.avatarContainer}>
                    <Ionicons name="person" size={75} color={Colors.background_light} />
                    
                    <View style={styles.cameraBadge}>
                        <Ionicons name="camera" size={16} color="#ffffff" />
                    </View>
                </View>
                <Text style={styles.avatarLabel}>Profile Photo</Text>
            </View>

            <View style={AuthStyles.blankSeperator} />

            {/* Form Input Section */}
            <View style={AuthStyles.inputGroup}>
                <Text style={AuthStyles.label}>Name</Text>
                <TextInput
                    style={AuthStyles.input}
                    placeholder="Enter your name"
                    placeholderTextColor={Colors.tabIconDefault}
                    value={name}
                    onChangeText={setName}
                    autoCapitalize="words"
                    autoCorrect={false}
                />
            </View>

            <View style={AuthStyles.blankSeperator} />
            <View style={AuthStyles.blankSeperator} />

            {/* Action Continue Button */}
            <TouchableOpacity
                style={[AuthStyles.loginButton, (!name.trim() || isLoading) && styles.continueButtonDisabled]}
                onPress={handleContinue}
                activeOpacity={0.8}
                disabled={isLoading}
            >
                {isLoading
                    ? <ActivityIndicator color="#fff" />
                    : <Text style={AuthStyles.loginButtonText}>Continue</Text>
                }
            </TouchableOpacity>

            <View style={AuthStyles.blankSeperator} />
            <View style={AuthStyles.blankSeperator} />

            {/* Validation Feedback Modal */}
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
        paddingHorizontal: 24,
        justifyContent: 'center',
        alignItems: 'center',
    },
    avatarWrapper: {
        alignItems: 'center',
        marginVertical: 10,
    },
    avatarContainer: {
        width: 130,
        height: 130,
        borderRadius: 65,
        backgroundColor: Colors.tint_dark,
        justifyContent: 'center',
        alignItems: 'center',
        position: 'relative',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 6,
        elevation: 3,
    },
    cameraBadge: {
        position: 'absolute',
        bottom: 2,
        right: 2,
        backgroundColor: Colors.text,
        width: 34,
        height: 34,
        borderRadius: 17,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 3,
        borderColor: Colors.background_light,
    },
    avatarLabel: {
        marginTop: 12,
        fontSize: 14,
        fontWeight: '600',
        color: Colors.text,
    },
    continueButtonDisabled: {
        opacity: 0.5,
    },
    buttonIcon: {
        marginLeft: 8,
        marginTop: 1,
    },
});