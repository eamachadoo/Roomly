// app/(auth)/register.tsx
import React, { useMemo, useState } from 'react';
import {
    View, Text, TextInput, TouchableOpacity, ScrollView, KeyboardAvoidingView,
    Platform, ActivityIndicator, StyleSheet, Modal, FlatList,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { AuthStyles } from '../../src/styles/AuthStyles';
import { Colors } from '../../src/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import AlertModal from '../../src/components/AlertModal';
import { api } from '../../src/api/auth';
import { INPUT_LIMITS, validateEmail, validatePassword, validatePhone } from '../../src/utils/validation';
import {
    COUNTRY_CALLING_CODES,
    CountryCallingCode,
    PORTUGAL_CALLING_CODE,
    countryFlag,
} from '../../src/constants/countryCallingCodes';



export default function RegisterScreen() {
    const router = useRouter();
    const [email, setEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [selectedCountry, setSelectedCountry] = useState(PORTUGAL_CALLING_CODE);
    const [isCountryPickerOpen, setIsCountryPickerOpen] = useState(false);
    const [countrySearch, setCountrySearch] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [isPasswordVisible, setIsPasswordVisible] = useState(false);
    const [isConfirmPasswordVisible, setIsConfirmPasswordVisible] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [showErrors, setShowErrors] = useState(false);
    const [focusedField, setFocusedField] = useState<'phone' | 'email' | 'password' | 'confirmPassword' | null>(null);
    const [alert, setAlert] = useState({ visible: false, title: '', message: '' });

    const filteredCountries = useMemo(() => {
        const query = countrySearch.trim().toLowerCase();
        if (!query) return COUNTRY_CALLING_CODES;
        return COUNTRY_CALLING_CODES.filter(country =>
            country.name.toLowerCase().includes(query)
            || country.dialCode.includes(query)
            || country.isoCode.toLowerCase().includes(query)
        );
    }, [countrySearch]);

    const phoneError = showErrors ? validatePhone(phone).error : undefined;
    const emailError = showErrors ? validateEmail(email).error : undefined;
    const passwordError = showErrors ? validatePassword(password) : undefined;
    const confirmPasswordError = showErrors && !confirmPassword
        ? 'Please confirm your password.'
        : confirmPassword.length > 0 && confirmPassword !== password
            ? 'Passwords do not match.'
            : undefined;

    const handleRegister = async () => {
        const validatedPhone = validatePhone(phone);
        const validatedEmail = validateEmail(email);
        const validatedPasswordError = validatePassword(password);
        const validatedConfirmPasswordError = !confirmPassword
            ? 'Please confirm your password.'
            : confirmPassword !== password
                ? 'Passwords do not match.'
                : undefined;

        if (validatedPhone.value !== phone) {
            setPhone(validatedPhone.value);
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
            const internationalPhone = `${selectedCountry.dialCode}${validatedPhone.value.replace(/^\+/, '')}`;
            await api.register(validatedEmail.value, password, internationalPhone);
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
                            <View style={[styles.phoneRow, phoneError ? { borderColor: Colors.error } : null]}>
                                <TouchableOpacity
                                    style={styles.countryButton}
                                    onPress={() => {
                                        setCountrySearch('');
                                        setIsCountryPickerOpen(true);
                                    }}
                                    activeOpacity={0.7}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Country code, ${selectedCountry.name} ${selectedCountry.dialCode}`}
                                >
                                    <Text style={styles.countryFlag}>{countryFlag(selectedCountry.isoCode)}</Text>
                                    <Text style={styles.countryCode}>{selectedCountry.dialCode}</Text>
                                    <Ionicons name="chevron-down" size={14} color={Colors.tabIconDefault} />
                                </TouchableOpacity>
                                <View style={styles.phoneDivider} />
                                <TextInput
                                    style={styles.phoneInput}
                                    placeholder={focusedField === 'phone' ? '' : '912 345 678'}
                                    placeholderTextColor={Colors.tabIconDefault}
                                    value={phone}
                                    onChangeText={value => setPhone(value.replace(/[^\d\s().-]/g, ''))}
                                    onFocus={() => setFocusedField('phone')}
                                    onBlur={() => setFocusedField(null)}
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                    keyboardType="phone-pad"
                                    textContentType="telephoneNumber"
                                    maxLength={20}
                                />
                            </View>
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
            <Modal
                visible={isCountryPickerOpen}
                transparent
                animationType="slide"
                statusBarTranslucent
                onRequestClose={() => setIsCountryPickerOpen(false)}
            >
                <View style={styles.countryModalOverlay}>
                    <View style={styles.countryModal}>
                        <View style={styles.countryModalHeader}>
                            <Text style={styles.countryModalTitle}>Select country</Text>
                            <TouchableOpacity
                                style={styles.countryModalClose}
                                onPress={() => setIsCountryPickerOpen(false)}
                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                accessibilityRole="button"
                                accessibilityLabel="Close country selector"
                            >
                                <Ionicons name="close" size={22} color={Colors.text} />
                            </TouchableOpacity>
                        </View>
                        <View style={styles.countrySearchRow}>
                            <Ionicons name="search" size={18} color={Colors.tabIconDefault} />
                            <TextInput
                                style={styles.countrySearchInput}
                                value={countrySearch}
                                onChangeText={setCountrySearch}
                                placeholder="Search country or code"
                                placeholderTextColor={Colors.tabIconDefault}
                                autoCapitalize="none"
                                autoCorrect={false}
                            />
                        </View>
                        <FlatList
                            data={filteredCountries}
                            keyExtractor={country => country.isoCode}
                            keyboardShouldPersistTaps="handled"
                            showsVerticalScrollIndicator={false}
                            renderItem={({ item }: { item: CountryCallingCode }) => {
                                const isSelected = item.isoCode === selectedCountry.isoCode;
                                return (
                                    <TouchableOpacity
                                        style={[styles.countryOption, isSelected && styles.countryOptionSelected]}
                                        onPress={() => {
                                            setSelectedCountry(item);
                                            setIsCountryPickerOpen(false);
                                        }}
                                        activeOpacity={0.7}
                                    >
                                        <Text style={styles.countryOptionFlag}>{countryFlag(item.isoCode)}</Text>
                                        <Text style={styles.countryOptionName}>{item.name}</Text>
                                        <Text style={styles.countryOptionCode}>{item.dialCode}</Text>
                                        {isSelected && <Ionicons name="checkmark" size={18} color={Colors.tint_dark} />}
                                    </TouchableOpacity>
                                );
                            }}
                            ListEmptyComponent={
                                <Text style={styles.noCountriesText}>No countries found</Text>
                            }
                        />
                    </View>
                </View>
            </Modal>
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
    phoneRow: {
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
        overflow: 'hidden',
    },
    countryButton: {
        height: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingLeft: 12,
        paddingRight: 8,
    },
    countryFlag: {
        fontSize: 20,
    },
    countryCode: {
        fontSize: 13,
        fontWeight: '600',
        color: Colors.text,
    },
    phoneDivider: {
        width: StyleSheet.hairlineWidth,
        height: 28,
        backgroundColor: Colors.icon,
    },
    phoneInput: {
        flex: 1,
        height: '100%',
        paddingHorizontal: 12,
        fontSize: 14,
        color: Colors.text,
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
    countryModalOverlay: {
        flex: 1,
        justifyContent: 'flex-end',
        backgroundColor: 'rgba(0,0,0,0.45)',
    },
    countryModal: {
        height: '78%',
        backgroundColor: Colors.background_light,
        borderTopLeftRadius: 18,
        borderTopRightRadius: 18,
        paddingTop: 16,
        paddingHorizontal: 16,
        paddingBottom: 24,
    },
    countryModalHeader: {
        minHeight: 40,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    countryModalTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: Colors.text,
    },
    countryModalClose: {
        width: 36,
        height: 36,
        alignItems: 'center',
        justifyContent: 'center',
    },
    countrySearchRow: {
        height: 46,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 14,
        marginBottom: 10,
        borderRadius: 10,
        backgroundColor: Colors.background,
        borderWidth: 1,
        borderColor: Colors.background_dark,
    },
    countrySearchInput: {
        flex: 1,
        height: '100%',
        fontSize: 15,
        color: Colors.text,
    },
    countryOption: {
        minHeight: 54,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 10,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: Colors.background_dark,
    },
    countryOptionSelected: {
        backgroundColor: Colors.background,
    },
    countryOptionFlag: {
        width: 30,
        fontSize: 22,
    },
    countryOptionName: {
        flex: 1,
        fontSize: 15,
        color: Colors.text,
    },
    countryOptionCode: {
        fontSize: 14,
        fontWeight: '600',
        color: Colors.tabIconDefault,
    },
    noCountriesText: {
        paddingVertical: 32,
        textAlign: 'center',
        color: Colors.tabIconDefault,
    },
});
