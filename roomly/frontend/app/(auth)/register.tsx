// app/(auth)/register.tsx
import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, KeyboardAvoidingView, Platform, ActivityIndicator, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { AuthStyles } from '../../src/styles/AuthStyles';
import { Colors } from '../../src/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import AlertModal from '../../src/components/AlertModal';
import { api } from '../../src/api/auth';



export default function RegisterScreen() {
    const router = useRouter();
    const [email, setEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [isPasswordVisible, setIsPasswordVisible] = useState(false);
    const [isConfirmPasswordVisible, setIsConfirmPasswordVisible] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [showErrors, setShowErrors] = useState(false);
    const [alert, setAlert] = useState({ visible: false, title: '', message: '' });

    const handleRegister = async () => {
        if (!email || !phone || !password || !confirmPassword) {
            setShowErrors(true);
            setAlert({ visible: true, title: 'Missing Fields', message: 'Please fill in all required fields.' });
            return;
        }
        if (password !== confirmPassword) {
            setAlert({ visible: true, title: 'Password Mismatch', message: 'Passwords do not match.' });
            return;
        }
        setIsLoading(true);
        try {
            await api.register(email, password, phone);
            const loginData = await api.login(email, password);
            await AsyncStorage.setItem('token', loginData.token!);
            await AsyncStorage.setItem('user', JSON.stringify(loginData.user));
            router.replace('/(onboarding)/personalize');
        } catch (err: any) {
            setAlert({ visible: true, title: 'Registration Failed', message: err.message });
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 60 : 0}
        >
            <ScrollView
                contentContainerStyle={{ flexGrow: 1 }}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
            >
                <View style={AuthStyles.container}>
                    <Text style={AuthStyles.title}>Create an account</Text>
                    <View style={AuthStyles.blankSeperator} />
                    <View style={AuthStyles.lineSeperator} />
                    <View style={AuthStyles.blankSeperator} />

                    {/* --- Input + actions card --- */}
                    <View style={styles.inputCard}>
                        {/* --- Phone Input Group --- */}
                        <View style={AuthStyles.inputGroup}>
                            <Text style={AuthStyles.label}>Phone Number</Text>
                            <TextInput
                                style={[styles.input, showErrors && !phone && { borderColor: Colors.error }]}
                                placeholder="..."
                                value={phone}
                                onChangeText={setPhone}
                                autoCapitalize="none"
                                autoCorrect={false}
                                keyboardType="phone-pad"
                                maxLength={20}
                            />
                        </View>
                        {/* --- Email Input Group --- */}
                        <View style={AuthStyles.inputGroup}>
                            <Text style={AuthStyles.label}>Email</Text>
                            <TextInput
                                style={[styles.input, showErrors && !email && { borderColor: Colors.error }]}
                                placeholder="..."
                                value={email}
                                onChangeText={setEmail}
                                autoCapitalize="none"
                                autoCorrect={false}
                                keyboardType="email-address"
                                maxLength={100}
                            />
                        </View>
                        {/* --- Password Input Group --- */}
                        <View style={AuthStyles.inputGroup}>
                            <Text style={AuthStyles.label}>Password</Text>
                            <View style={[styles.passwordRow, (showErrors && !password) || (confirmPassword.length > 0 && password !== confirmPassword) ? { borderColor: Colors.error } : null]}>
                                <TextInput
                                    style={styles.passwordInputInner}
                                    placeholder="..."
                                    value={password}
                                    onChangeText={setPassword}
                                    secureTextEntry={!isPasswordVisible}
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                    maxLength={64}
                                />
                                <TouchableOpacity
                                    onPress={() => setIsPasswordVisible(!isPasswordVisible)}
                                    style={AuthStyles.eyeIcon}
                                >
                                    <Ionicons
                                        name={isPasswordVisible ? "eye-off" : "eye"}
                                        size={22}
                                        color={Colors.icon}
                                    />
                                </TouchableOpacity>
                            </View>
                        </View>
                        {/* --- Confirm Password Input Group --- */}
                        <View style={AuthStyles.inputGroup}>
                            <Text style={AuthStyles.label}>Confirm Password</Text>
                            <View style={[styles.passwordRow, (showErrors && !confirmPassword) || (confirmPassword.length > 0 && confirmPassword !== password) ? { borderColor: Colors.error } : null]}>
                                <TextInput
                                    style={styles.passwordInputInner}
                                    placeholder="..."
                                    value={confirmPassword}
                                    onChangeText={setConfirmPassword}
                                    secureTextEntry={!isConfirmPasswordVisible}
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                    maxLength={64}
                                />
                                <TouchableOpacity
                                    onPress={() => setIsConfirmPasswordVisible(!isConfirmPasswordVisible)}
                                    style={AuthStyles.eyeIcon}
                                >
                                    <Ionicons
                                        name={isConfirmPasswordVisible ? "eye-off" : "eye"}
                                        size={22}
                                        color={Colors.icon}
                                    />
                                </TouchableOpacity>
                            </View>
                        </View>
                        <TouchableOpacity
                            style={[AuthStyles.loginButton, { marginTop: 8 }]}
                            onPress={handleRegister}
                            activeOpacity={0.8}
                            disabled={isLoading}
                        >
                            {isLoading
                                ? <ActivityIndicator color="#fff" />
                                : <Text style={AuthStyles.loginButtonText}>Register</Text>
                            }
                        </TouchableOpacity>
                        <View style={[AuthStyles.createAccountContainer, { marginTop: 0 }]}>
                            <Text style={AuthStyles.createAccountText}>Already have an account? </Text>
                            <TouchableOpacity onPress={() => router.push('/(auth)/login')}>
                                <Text style={AuthStyles.createAccountLink}>Log in!</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    <View style={AuthStyles.blankSeperator} />
                </View>
            </ScrollView>
            <AlertModal
                visible={alert.visible}
                title={alert.title}
                message={alert.message}
                onClose={() => setAlert({ ...alert, visible: false })}
            />
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    inputCard: {
        width: '100%',
        backgroundColor: Colors.background,
        borderRadius: 16,
        padding: 12,
        gap: 10,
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
    passwordRow: {
        flexDirection: 'row',
        alignItems: 'center',
        width: '100%',
        height: 50,
        backgroundColor: Colors.background_light,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: 'transparent',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 3,
        elevation: 1,
    },
    passwordInputInner: {
        flex: 1,
        height: '100%',
        paddingHorizontal: 15,
        fontSize: 14,
        color: Colors.text,
    },
});
