// app/(auth)/register.tsx
import React, { useState } from 'react';
import {
    View, Text, TextInput, TouchableOpacity, ScrollView, KeyboardAvoidingView,
    Platform, ActivityIndicator, StyleSheet,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { AuthStyles } from '../../src/styles/AuthStyles';
import { Colors } from '../../src/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import AlertModal from '../../src/components/AlertModal';
import CountryPhoneInput from '../../src/components/CountryPhoneInput';
import { api } from '../../src/api/auth';
import { INPUT_LIMITS, validateEmail, validatePassword, validatePhone } from '../../src/utils/validation';
import {
    buildInternationalPhone,
    PORTUGAL_CALLING_CODE,
} from '../../src/constants/countryCallingCodes';



export default function RegisterScreen() {
    const router = useRouter();
    const [email, setEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [selectedCountry, setSelectedCountry] = useState(PORTUGAL_CALLING_CODE);
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [isPasswordVisible, setIsPasswordVisible] = useState(false);
    const [isConfirmPasswordVisible, setIsConfirmPasswordVisible] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [showErrors, setShowErrors] = useState(false);
    const [focusedField, setFocusedField] = useState<'phone' | 'email' | 'password' | 'confirmPassword' | null>(null);
    const [alert, setAlert] = useState({ visible: false, title: '', message: '' });

    const phoneError = showErrors ? validatePhone(phone).error : undefined;
    const emailError = showErrors ? validateEmail(email).error : undefined;
    const passwordError = showErrors ? validatePassword(password) : undefined;
    const confirmPasswordError = showErrors && !confirmPassword
        ? 'Please confirm your password.'
        : confirmPassword.length > 0 && confirmPassword !== password
            ? 'Passwords do not match.'
            : undefined;

    const handleRegister = async () => {
        const validatedNationalPhone = validatePhone(phone);
        const internationalPhone = buildInternationalPhone(selectedCountry, validatedNationalPhone.value);
        const validatedPhone = validatedNationalPhone.error
            ? validatedNationalPhone
            : validatePhone(internationalPhone);
        const validatedEmail = validateEmail(email);
        const validatedPasswordError = validatePassword(password);
        const validatedConfirmPasswordError = !confirmPassword
            ? 'Please confirm your password.'
            : confirmPassword !== password
                ? 'Passwords do not match.'
                : undefined;

        if (validatedNationalPhone.value !== phone) {
            setPhone(validatedNationalPhone.value);
        }
        if (validatedEmail.value !== email) {
            setEmail(validatedEmail.value);
        }

        const validationError = validatedPhone.error
            ?? validatedEmail.error
            ?? validatedPasswordError
            ?? validatedConfirmPasswordError;

        if (validationError) {
            setShowErrors(true);
            setAlert({ visible: true, title: 'Registration Failed', message: validationError });
            return;
        }
        setShowErrors(false);
        setIsLoading(true);
        try {
            await api.register(validatedEmail.value, password, validatedPhone.value);
            const loginData = await api.login(validatedEmail.value, password);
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
                            <CountryPhoneInput
                                value={phone}
                                onChangeText={setPhone}
                                selectedCountry={selectedCountry}
                                onSelectCountry={setSelectedCountry}
                                hasError={!!phoneError}
                                placeholder={focusedField === 'phone' ? '' : 'Phone number'}
                                onFocus={() => setFocusedField('phone')}
                                onBlur={() => setFocusedField(null)}
                            />
                            {phoneError && <Text style={AuthStyles.fieldError}>{phoneError}</Text>}
                        </View>
                        {/* --- Email Input Group --- */}
                        <View style={AuthStyles.inputGroup}>
                            <Text style={AuthStyles.label}>Email</Text>
                            <TextInput
                                style={[styles.input, emailError ? { borderColor: Colors.error } : null]}
                                placeholder={focusedField === 'email' ? '' : 'your_email@mail.com'}
                                value={email}
                                onChangeText={setEmail}
                                onFocus={() => setFocusedField('email')}
                                onBlur={() => setFocusedField(null)}
                                autoCapitalize="none"
                                autoCorrect={false}
                                keyboardType="email-address"
                                maxLength={INPUT_LIMITS.emailMax}
                            />
                            {emailError && <Text style={AuthStyles.fieldError}>{emailError}</Text>}
                        </View>
                        {/* --- Password Input Group --- */}
                        <View style={AuthStyles.inputGroup}>
                            <Text style={AuthStyles.label}>Password</Text>
                            <View style={[styles.passwordRow, passwordError ? { borderColor: Colors.error } : null]}>
                                <TextInput
                                    style={styles.passwordInputInner}
                                    placeholder={focusedField === 'password' ? '' : '*****'}
                                    value={password}
                                    onChangeText={setPassword}
                                    onFocus={() => setFocusedField('password')}
                                    onBlur={() => setFocusedField(null)}
                                    secureTextEntry={!isPasswordVisible}
                                    autoCapitalize="none"
                                    autoCorrect={false}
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
                            {passwordError && <Text style={AuthStyles.fieldError}>{passwordError}</Text>}
                        </View>
                        {/* --- Confirm Password Input Group --- */}
                        <View style={AuthStyles.inputGroup}>
                            <Text style={AuthStyles.label}>Confirm Password</Text>
                            <View style={[styles.passwordRow, confirmPasswordError ? { borderColor: Colors.error } : null]}>
                                <TextInput
                                    style={styles.passwordInputInner}
                                    placeholder={focusedField === 'confirmPassword' ? '' : '*****'}
                                    value={confirmPassword}
                                    onChangeText={setConfirmPassword}
                                    onFocus={() => setFocusedField('confirmPassword')}
                                    onBlur={() => setFocusedField(null)}
                                    secureTextEntry={!isConfirmPasswordVisible}
                                    autoCapitalize="none"
                                    autoCorrect={false}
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
                            {confirmPasswordError && <Text style={AuthStyles.fieldError}>{confirmPasswordError}</Text>}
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
