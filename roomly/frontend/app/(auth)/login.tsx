import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, Image, ActivityIndicator, StyleSheet, Modal } from 'react-native';
import AlertModal from '../../src/components/AlertModal';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Colors } from '../../src/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { AuthStyles } from '../../src/styles/AuthStyles';
import { api } from '../../src/api/auth';
import { householdApi } from '../../src/api/household';
import { useAuth } from '../../src/context/AuthContext';
import { useHousehold } from '../../src/context/HouseholdContext';
import {
    INPUT_LIMITS,
    validateEmail,
    validateLoginIdentifier,
    validatePassword,
    validatePhone,
} from '../../src/utils/validation';
import CountryPhoneInput from '../../src/components/CountryPhoneInput';
import {
    buildInternationalPhone,
    PORTUGAL_CALLING_CODE,
} from '../../src/constants/countryCallingCodes';

type LoginMode = 'email' | 'phone';

export default function LoginScreen() {
    const router = useRouter();
    const { setAuthState } = useAuth();
    const { setFocusedHousehold, setAllHouseholds } = useHousehold();
    const [loginMode, setLoginMode] = useState<LoginMode>('email');
    const [email, setEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [selectedCountry, setSelectedCountry] = useState(PORTUGAL_CALLING_CODE);
    const [password, setPassword] = useState('');
    const [isPasswordVisible, setIsPasswordVisible] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [showErrors, setShowErrors] = useState(false);
    const [focusedField, setFocusedField] = useState<'identifier' | 'password' | null>(null);
    const [isRecoveryOpen, setIsRecoveryOpen] = useState(false);
    const [recoveryIdentifier, setRecoveryIdentifier] = useState('');
    const [showRecoveryErrors, setShowRecoveryErrors] = useState(false);
    const [isRecoveryFocused, setIsRecoveryFocused] = useState(false);
    const [alert, setAlert] = useState({ visible: false, title: '', message: '' });

    const identifierError = showErrors
        ? loginMode === 'email'
            ? validateEmail(email).error
            : validatePhone(phone).error
        : undefined;
    const passwordError = showErrors ? validatePassword(password) : undefined;
    const recoveryIdentifierError = showRecoveryErrors ? validateLoginIdentifier(recoveryIdentifier).error : undefined;

    const openRecoveryModal = () => {
        const currentIdentifier = loginMode === 'email'
            ? email
            : phone.trim()
                ? buildInternationalPhone(selectedCountry, validatePhone(phone).value)
                : '';
        setRecoveryIdentifier(currentIdentifier);
        setShowRecoveryErrors(false);
        setIsRecoveryFocused(false);
        setIsRecoveryOpen(true);
    };

    const closeRecoveryModal = () => {
        setShowRecoveryErrors(false);
        setIsRecoveryFocused(false);
        setIsRecoveryOpen(false);
    };

    const handleRecoverySubmit = () => {
        const validatedIdentifier = validateLoginIdentifier(recoveryIdentifier);

        if (validatedIdentifier.value !== recoveryIdentifier) {
            setRecoveryIdentifier(validatedIdentifier.value);
        }
        if (validatedIdentifier.error) {
            setShowRecoveryErrors(true);
            return;
        }

        closeRecoveryModal();
        setAlert({
            visible: true,
            title: 'Password Recovery',
            message: 'Password recovery is not connected yet.',
        });
    };

    const handleLogin = async () => {
        const validatedNationalPhone = validatePhone(phone);
        const internationalPhone = buildInternationalPhone(selectedCountry, validatedNationalPhone.value);
        const validatedIdentifier = loginMode === 'email'
            ? validateEmail(email)
            : validatedNationalPhone.error
                ? validatedNationalPhone
                : validatePhone(internationalPhone);
        const validatedPasswordError = validatePassword(password);

        if (loginMode === 'email' && validatedIdentifier.value !== email) {
            setEmail(validatedIdentifier.value);
        }
        if (loginMode === 'phone' && validatedNationalPhone.value !== phone) {
            setPhone(validatedNationalPhone.value);
        }

        if (validatedIdentifier.error || validatedPasswordError) {
            setShowErrors(true);
            setAlert({
                visible: true,
                title: 'Login Failed',
                message: validatedIdentifier.error ?? validatedPasswordError ?? 'Please check your login details.',
            });
            return;
        }
        setShowErrors(false);
        setIsLoading(true);
        try {
            const loginIdentifier = loginMode === 'email'
                ? validatedIdentifier.value
                : validatedIdentifier.value;
            const data = await api.login(loginIdentifier, password);
            const token = data.token!;
            await AsyncStorage.setItem('token', token);
            await AsyncStorage.setItem('user', JSON.stringify(data.user));

            const hasName = !!data.user.name?.trim();
            let hasHousehold = false;

            if (hasName) {
                try {
                    const households = await householdApi.getUserHouseholds(token);
                    if (households.length > 0) {
                        const focused = households[0];
                        await AsyncStorage.setItem('focused_household_id', String(focused.id));
                        setFocusedHousehold(focused);
                        setAllHouseholds(households);
                        hasHousehold = true;
                    }
                } catch {
                    // non-fatal — user goes to household selector
                }
            }

            setAuthState({ isAuthenticated: true, hasName, hasHousehold });

            if (!hasName) {
                router.replace('/(onboarding)/personalize');
            } else if (!hasHousehold) {
                router.replace('/(onboarding)/household-selector');
            } else {
                router.replace('/(tabs)/home');
            }
        }
        catch (err: any) {
            setAlert({ visible: true, title: 'Login Failed', message: err.message });
        }
        finally {
            setIsLoading(false);
        }
    };

    return (
        <View style={AuthStyles.container}>
            <Image
                source={require('../../assets/images/roomly_logo.png')}
                style={AuthStyles.logo}
                resizeMode="contain"
            />
            <View style={AuthStyles.blankSeperator} />
            <View style={AuthStyles.lineSeperator} />
            <View style={AuthStyles.blankSeperator} />
            {/* --- Input + actions card --- */}
            <View style={styles.inputCard}>
                <View style={AuthStyles.inputGroup}>
                    <View style={styles.loginModeSelector}>
                        <TouchableOpacity
                            style={[styles.loginModeOption, loginMode === 'email' && styles.loginModeOptionActive]}
                            onPress={() => {
                                setLoginMode('email');
                                setShowErrors(false);
                                setFocusedField(null);
                            }}
                            activeOpacity={0.8}
                        >
                            <Ionicons
                                name="mail-outline"
                                size={16}
                                color={loginMode === 'email' ? Colors.background_light : Colors.tabIconDefault}
                            />
                            <Text style={[styles.loginModeText, loginMode === 'email' && styles.loginModeTextActive]}>
                                Email
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.loginModeOption, loginMode === 'phone' && styles.loginModeOptionActive]}
                            onPress={() => {
                                setLoginMode('phone');
                                setShowErrors(false);
                                setFocusedField(null);
                            }}
                            activeOpacity={0.8}
                        >
                            <Ionicons
                                name="call-outline"
                                size={16}
                                color={loginMode === 'phone' ? Colors.background_light : Colors.tabIconDefault}
                            />
                            <Text style={[styles.loginModeText, loginMode === 'phone' && styles.loginModeTextActive]}>
                                Phone
                            </Text>
                        </TouchableOpacity>
                    </View>
                    <Text style={AuthStyles.label}>
                        {loginMode === 'email' ? 'Email' : 'Phone Number'}
                    </Text>
                    {loginMode === 'email' ? (
                        <TextInput
                            style={[styles.input, identifierError ? { borderColor: Colors.error } : null]}
                            placeholder={focusedField === 'identifier' ? '' : 'your_email@mail.com'}
                            placeholderTextColor={Colors.tabIconDefault}
                            value={email}
                            onChangeText={setEmail}
                            onFocus={() => setFocusedField('identifier')}
                            onBlur={() => setFocusedField(null)}
                            autoCapitalize="none"
                            autoCorrect={false}
                            keyboardType="email-address"
                            textContentType="emailAddress"
                            maxLength={INPUT_LIMITS.emailMax}
                        />
                    ) : (
                        <CountryPhoneInput
                            value={phone}
                            onChangeText={setPhone}
                            selectedCountry={selectedCountry}
                            onSelectCountry={setSelectedCountry}
                            hasError={!!identifierError}
                            placeholder={focusedField === 'identifier' ? '' : 'Phone number'}
                            onFocus={() => setFocusedField('identifier')}
                            onBlur={() => setFocusedField(null)}
                        />
                    )}
                    {identifierError && <Text style={AuthStyles.fieldError}>{identifierError}</Text>}
                </View>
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
                                name={isPasswordVisible ? 'eye-off' : 'eye'}
                                size={22}
                                color={Colors.icon}
                            />
                        </TouchableOpacity>
                    </View>
                    {passwordError && <Text style={AuthStyles.fieldError}>{passwordError}</Text>}
                </View>
                <TouchableOpacity
                    onPress={openRecoveryModal}
                    style={styles.forgotPasswordContainer}
                    activeOpacity={0.7}
                >
                    <Text style={styles.forgotPasswordText}>Forgot your password?</Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[AuthStyles.loginButton, { marginTop: 8 }]}
                    onPress={handleLogin}
                    activeOpacity={0.8}
                    disabled={isLoading}
                >
                    {isLoading
                        ? <ActivityIndicator color="#fff" />
                        : <Text style={AuthStyles.loginButtonText}>Login</Text>
                    }
                </TouchableOpacity>
                <View style={[AuthStyles.createAccountContainer, { marginTop: 0 }]}>
                    <Text style={AuthStyles.createAccountText}>New to Roomly? </Text>
                    <TouchableOpacity onPress={() => router.push('/(auth)/register')}>
                        <Text style={AuthStyles.createAccountLink}>Register here!</Text>
                    </TouchableOpacity>
                </View>
            </View>
            <Modal
                visible={isRecoveryOpen}
                transparent
                animationType="fade"
                statusBarTranslucent
                onRequestClose={closeRecoveryModal}
            >
                <View style={styles.recoveryOverlay}>
                    <View style={styles.recoveryCard}>
                        <View style={styles.recoveryHeader}>
                            <Text style={styles.recoveryTitle}>Reset Password</Text>
                            <TouchableOpacity
                                onPress={closeRecoveryModal}
                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                activeOpacity={0.7}
                            >
                                <Ionicons name="close" size={22} color={Colors.tabIconDefault} />
                            </TouchableOpacity>
                        </View>
                        <View style={AuthStyles.inputGroup}>
                            <Text style={AuthStyles.label}>Email or Phone Number</Text>
                            <TextInput
                                style={[styles.input, recoveryIdentifierError ? { borderColor: Colors.error } : null]}
                                placeholder={isRecoveryFocused ? '' : 'Insert your email or phone number'}
                                placeholderTextColor={Colors.tabIconDefault}
                                value={recoveryIdentifier}
                                onChangeText={setRecoveryIdentifier}
                                onFocus={() => setIsRecoveryFocused(true)}
                                onBlur={() => setIsRecoveryFocused(false)}
                                autoCapitalize="none"
                                autoCorrect={false}
                                keyboardType="default"
                                maxLength={INPUT_LIMITS.emailMax}
                            />
                            {recoveryIdentifierError && <Text style={AuthStyles.fieldError}>{recoveryIdentifierError}</Text>}
                        </View>
                        <View style={styles.recoveryActions}>
                            <TouchableOpacity
                                style={styles.recoveryCancelButton}
                                onPress={closeRecoveryModal}
                                activeOpacity={0.7}
                            >
                                <Text style={styles.recoveryCancelText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.recoverySubmitButton}
                                onPress={handleRecoverySubmit}
                                activeOpacity={0.8}
                            >
                                <Text style={styles.recoverySubmitText}>Continue</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
            <AlertModal
                visible={alert.visible}
                title={alert.title}
                message={alert.message}
                onClose={() => setAlert({ ...alert, visible: false })}
            />
        </View>
    )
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
    loginModeSelector: {
        flexDirection: 'row',
        height: 40,
        padding: 3,
        marginBottom: 10,
        borderRadius: 10,
        backgroundColor: Colors.background_dark,
    },
    loginModeOption: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        borderRadius: 8,
    },
    loginModeOptionActive: {
        backgroundColor: Colors.tint_dark,
    },
    loginModeText: {
        fontSize: 13,
        fontWeight: '600',
        color: Colors.tabIconDefault,
    },
    loginModeTextActive: {
        color: Colors.background_light,
    },
    forgotPasswordContainer: {
        width: '100%',
        alignItems: 'flex-end',
    },
    forgotPasswordText: {
        fontSize: 12,
        color: Colors.tint,
        textDecorationLine: 'underline',
        fontWeight: '400',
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
    recoveryOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        padding: 28,
    },
    recoveryCard: {
        backgroundColor: Colors.background,
        borderRadius: 16,
        padding: 20,
        gap: 14,
    },
    recoveryHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    recoveryTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: Colors.text,
    },
    recoveryActions: {
        flexDirection: 'row',
        gap: 10,
    },
    recoveryCancelButton: {
        flex: 1,
        height: 46,
        borderRadius: 12,
        backgroundColor: Colors.background_dark,
        alignItems: 'center',
        justifyContent: 'center',
    },
    recoveryCancelText: {
        fontSize: 15,
        fontWeight: '600',
        color: Colors.tabIconDefault,
    },
    recoverySubmitButton: {
        flex: 1,
        height: 46,
        borderRadius: 12,
        backgroundColor: Colors.tint_dark,
        alignItems: 'center',
        justifyContent: 'center',
    },
    recoverySubmitText: {
        fontSize: 15,
        fontWeight: '700',
        color: Colors.background_light,
    },
});
