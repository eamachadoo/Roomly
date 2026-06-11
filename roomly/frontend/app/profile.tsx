import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Colors, Fonts } from '../src/constants/theme';
import AlertModal from '../src/components/AlertModal';
import React, { useEffect, useState } from 'react';
import {
    View, Text, StyleSheet, TouchableOpacity, ScrollView,
    TextInput, ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { User, api } from '../src/api/auth';
import CountryPhoneInput from '../src/components/CountryPhoneInput';
import { useAuth } from '../src/context/AuthContext';
import { useHousehold } from '../src/context/HouseholdContext';
import { INPUT_LIMITS, validatePersonName, validatePhone } from '../src/utils/validation';
import {
    buildInternationalPhone,
    PORTUGAL_CALLING_CODE,
    splitPhoneNumber,
} from '../src/constants/countryCallingCodes';

export default function ProfileScreen() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { setAuthState } = useAuth();
    const { setFocusedHousehold, setAllHouseholds } = useHousehold();
    const [alert, setAlert] = useState({ visible: false, title: '', message: '' });
    const [confirmAlert, setConfirmAlert] = useState<{ visible: boolean; title: string; message: string; label: string; danger: boolean; onConfirm: () => void }>({
        visible: false, title: '', message: '', label: 'Confirm', danger: false, onConfirm: () => {},
    });
    const [user, setUser] = useState<User | null>(null);

    const [isEditing, setIsEditing] = useState(false);
    const [editName, setEditName] = useState('');
    const [editPhone, setEditPhone] = useState('');
    const [editPhoneCountry, setEditPhoneCountry] = useState(PORTUGAL_CALLING_CODE);
    const [isSaving, setIsSaving] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [showEditErrors, setShowEditErrors] = useState(false);
    const [focusedField, setFocusedField] = useState<'name' | 'phone' | null>(null);

    const nameError = isEditing && showEditErrors ? validatePersonName(editName).error : undefined;
    const phoneError = isEditing && showEditErrors ? validatePhone(editPhone).error : undefined;

    useEffect(() => {
        const loadUser = async () => {
            const stored = await AsyncStorage.getItem('user');
            const token = await AsyncStorage.getItem('token');
            if (stored) setUser(JSON.parse(stored));
            if (token) {
                try {
                    const me = await api.verifyToken(token);
                    setUser(prev => prev ? { ...prev, name: me.name, email: me.email } : null);
                } catch {}
            }
        };
        loadUser();
    }, []);

    const startEditing = () => {
        const parsedPhone = splitPhoneNumber(user?.phone ?? '');
        setEditName(user?.name ?? '');
        setEditPhone(parsedPhone.nationalNumber);
        setEditPhoneCountry(parsedPhone.country);
        setShowEditErrors(false);
        setFocusedField(null);
        setIsEditing(true);
    };

    const cancelEditing = () => {
        setShowEditErrors(false);
        setFocusedField(null);
        setIsEditing(false);
    };

    const handleSave = async () => {
        const validatedName = validatePersonName(editName);
        const validatedNationalPhone = validatePhone(editPhone);
        const internationalPhone = buildInternationalPhone(editPhoneCountry, validatedNationalPhone.value);
        const validatedPhone = validatedNationalPhone.error
            ? validatedNationalPhone
            : validatePhone(internationalPhone);

        if (validatedName.value !== editName) {
            setEditName(validatedName.value);
        }
        if (validatedNationalPhone.value !== editPhone) {
            setEditPhone(validatedNationalPhone.value);
        }

        const validationError = validatedName.error ?? validatedPhone.error;
        if (validationError) {
            setShowEditErrors(true);
            setAlert({ visible: true, title: 'Update Failed', message: validationError });
            return;
        }
        setShowEditErrors(false);

        const token = await AsyncStorage.getItem('token');
        if (!token) return;
        setIsSaving(true);
        try {
            const updated = await api.updateAccount(validatedName.value, validatedPhone.value, token);
            const nextUser = { ...(user ?? updated), name: updated.name, phone: updated.phone };
            setUser(prev => prev ? { ...prev, name: updated.name, phone: updated.phone } : updated);
            await AsyncStorage.setItem('user', JSON.stringify(nextUser));
            setIsEditing(false);
        } catch (err: any) {
            setAlert({ visible: true, title: 'Update Failed', message: err.message });
        } finally {
            setIsSaving(false);
        }
    };

    const clearSession = async () => {
        await AsyncStorage.multiRemove(['token', 'user', 'focused_household_id', 'schedule_preferences', 'preferences_done']);
        setFocusedHousehold(null);
        setAllHouseholds([]);
        setAuthState({ isAuthenticated: false, hasName: false, hasHousehold: false });
        router.replace('/(auth)/login');
    };

    const handleLogout = () => {
        setConfirmAlert({
            visible: true,
            title: 'Log Out',
            message: 'You will be signed out of your account.',
            label: 'Log Out',
            danger: false,
            onConfirm: clearSession,
        });
    };

    const handleDeleteAccount = () => {
        setConfirmAlert({
            visible: true,
            title: 'Delete Account',
            message: 'This will permanently delete your account and all your data. This cannot be undone.',
            label: 'Delete',
            danger: true,
            onConfirm: async () => {
                const token = await AsyncStorage.getItem('token');
                if (!token) return;
                setIsDeleting(true);
                try {
                    await api.deleteAccount(token);
                    await clearSession();
                } catch (err: any) {
                    setIsDeleting(false);
                    setAlert({ visible: true, title: 'Error', message: err.message });
                }
            },
        });
    };

    const initials = user?.name
        ? user.name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()
        : '?';

    return (
        <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
            <View style={styles.screen}>
                {/* ── Header ── */}
                <View style={[styles.header, { paddingTop: insets.top }]}>
                    <TouchableOpacity
                        onPress={() => router.back()}
                        hitSlop={{ top: 16, bottom: 16, left: 20, right: 20 }}
                        style={styles.backBtn}
                        activeOpacity={0.7}
                    >
                        <Ionicons name="arrow-back" size={24} color={Colors.background_light} />
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>Profile</Text>
                    <View style={styles.headerSpacer} />
                </View>

                <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

                    {/* ── Avatar / info card ── */}
                    <View style={styles.avatarCard}>
                        <View style={styles.avatarCircle}>
                            <Text style={styles.avatarText}>{initials}</Text>
                        </View>

                        {isEditing ? (
                            <View style={styles.editFields}>
                                <View style={styles.fieldGroup}>
                                    <Text style={styles.fieldLabel}>Name</Text>
                                    <TextInput
                                        style={[styles.fieldInput, nameError ? styles.fieldInputError : null]}
                                        value={editName}
                                        onChangeText={setEditName}
                                        placeholder={focusedField === 'name' ? '' : 'Your name'}
                                        placeholderTextColor={Colors.tabIconDefault}
                                        onFocus={() => setFocusedField('name')}
                                        onBlur={() => setFocusedField(null)}
                                        autoCapitalize="words"
                                        autoCorrect={false}
                                        maxLength={INPUT_LIMITS.nameMax}
                                    />
                                    {nameError && <Text style={styles.fieldError}>{nameError}</Text>}
                                </View>
                                <View style={styles.fieldGroup}>
                                    <Text style={styles.fieldLabel}>Phone</Text>
                                    <CountryPhoneInput
                                        value={editPhone}
                                        onChangeText={setEditPhone}
                                        selectedCountry={editPhoneCountry}
                                        onSelectCountry={setEditPhoneCountry}
                                        hasError={!!phoneError}
                                        placeholder={focusedField === 'phone' ? '' : 'Your phone number'}
                                        onFocus={() => setFocusedField('phone')}
                                        onBlur={() => setFocusedField(null)}
                                    />
                                    {phoneError && <Text style={styles.fieldError}>{phoneError}</Text>}
                                </View>
                                <Text style={styles.emailReadOnly}>{user?.email}</Text>

                                <View style={styles.editActions}>
                                    <TouchableOpacity
                                        style={styles.cancelBtn}
                                        onPress={cancelEditing}
                                        activeOpacity={0.7}
                                        disabled={isSaving}
                                    >
                                        <Text style={styles.cancelBtnText}>Cancel</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={styles.saveBtn}
                                        onPress={handleSave}
                                        activeOpacity={0.8}
                                        disabled={isSaving}
                                    >
                                        {isSaving
                                            ? <ActivityIndicator color={Colors.background_light} size="small" />
                                            : <Text style={styles.saveBtnText}>Save</Text>
                                        }
                                    </TouchableOpacity>
                                </View>
                            </View>
                        ) : (
                            <>
                                <Text style={styles.userName}>{user?.name || '—'}</Text>
                                <Text style={styles.userEmail}>{user?.email || '—'}</Text>
                                {!!user?.phone && (
                                    <View style={styles.phoneRow}>
                                        <Ionicons name="call-outline" size={14} color={Colors.tabIconDefault} />
                                        <Text style={styles.userPhone}>{user.phone}</Text>
                                    </View>
                                )}
                            </>
                        )}
                    </View>

                    {/* ── Account section ── */}
                    <Text style={styles.sectionLabel}>ACCOUNT</Text>
                    <View style={styles.menuCard}>
                        <TouchableOpacity style={styles.menuItem} activeOpacity={0.7} onPress={startEditing}>
                            <View style={styles.menuIconWrap}>
                                <Ionicons name="create-outline" size={20} color={Colors.tint_dark} />
                            </View>
                            <Text style={styles.menuText}>Edit Account</Text>
                            <Ionicons name="chevron-forward" size={18} color={Colors.tabIconDefault} />
                        </TouchableOpacity>
                        <View style={styles.divider} />
                        <TouchableOpacity style={styles.menuItem} activeOpacity={0.7} onPress={() => router.push('/schedule-edit')}>
                            <View style={styles.menuIconWrap}>
                                <Ionicons name="calendar-outline" size={20} color={Colors.tint_dark} />
                            </View>
                            <Text style={styles.menuText}>My Schedule</Text>
                            <Ionicons name="chevron-forward" size={18} color={Colors.tabIconDefault} />
                        </TouchableOpacity>
                        <View style={styles.divider} />
                        <TouchableOpacity style={styles.menuItem} activeOpacity={0.7} onPress={handleLogout}>
                            <View style={styles.menuIconWrap}>
                                <Ionicons name="log-out-outline" size={20} color={Colors.tint_dark} />
                            </View>
                            <Text style={styles.menuText}>Log Out</Text>
                            <Ionicons name="chevron-forward" size={18} color={Colors.tabIconDefault} />
                        </TouchableOpacity>
                    </View>

                    {/* ── Danger zone ── */}
                    <Text style={styles.sectionLabel}>DANGER ZONE</Text>
                    <View style={styles.menuCard}>
                        <TouchableOpacity
                            style={styles.menuItem}
                            activeOpacity={0.7}
                            onPress={handleDeleteAccount}
                            disabled={isDeleting}
                        >
                            <View style={styles.menuIconWrapDanger}>
                                {isDeleting
                                    ? <ActivityIndicator size="small" color={Colors.error} />
                                    : <Ionicons name="trash-outline" size={20} color={Colors.error} />
                                }
                            </View>
                            <Text style={styles.menuTextDanger}>Delete Account</Text>
                            {!isDeleting && <Ionicons name="chevron-forward" size={18} color={Colors.error} />}
                        </TouchableOpacity>
                    </View>

                </ScrollView>

                <AlertModal
                    visible={alert.visible}
                    title={alert.title}
                    message={alert.message}
                    onClose={() => setAlert({ ...alert, visible: false })}
                />
                <AlertModal
                    visible={confirmAlert.visible}
                    title={confirmAlert.title}
                    message={confirmAlert.message}
                    confirmLabel={confirmAlert.label}
                    confirmDanger={confirmAlert.danger}
                    onClose={() => setConfirmAlert({ ...confirmAlert, visible: false })}
                    onConfirm={confirmAlert.onConfirm}
                />
            </View>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    screen: {
        flex: 1,
        backgroundColor: Colors.background_light,
    },
    header: {
        paddingBottom: 14,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        gap: 12,
        backgroundColor: Colors.tint_dark,
    },
    backBtn: {
        padding: 6,
        marginTop: -6,
    },
    headerTitle: {
        flex: 1,
        fontFamily: Fonts.sifonn,
        fontSize: 20,
        color: Colors.background_light,
    },
    headerSpacer: {
        width: 36,
    },
    content: {
        padding: 16,
        paddingBottom: 40,
        gap: 12,
    },
    // Avatar card
    avatarCard: {
        backgroundColor: Colors.background,
        borderRadius: 16,
        padding: 24,
        alignItems: 'center',
        gap: 6,
    },
    avatarCircle: {
        width: 90,
        height: 90,
        borderRadius: 45,
        backgroundColor: Colors.tint_dark,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 6,
    },
    avatarText: {
        fontFamily: Fonts.sifonn,
        fontSize: 32,
        color: Colors.background_light,
    },
    userName: {
        fontFamily: Fonts.sifonn,
        fontSize: 22,
        color: Colors.text,
    },
    userEmail: {
        fontSize: 14,
        color: Colors.tabIconDefault,
    },
    phoneRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        marginTop: 2,
    },
    userPhone: {
        fontSize: 14,
        color: Colors.tabIconDefault,
    },
    // Edit mode
    editFields: {
        width: '100%',
        gap: 10,
        marginTop: 4,
    },
    fieldGroup: {
        width: '100%',
        gap: 4,
    },
    fieldLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: Colors.tabIconDefault,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        marginLeft: 4,
    },
    fieldInput: {
        width: '100%',
        height: 48,
        backgroundColor: Colors.background_light,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: 'transparent',
        paddingHorizontal: 14,
        fontSize: 15,
        color: Colors.text,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 3,
        elevation: 1,
    },
    fieldInputError: {
        borderColor: Colors.error,
    },
    fieldError: {
        marginTop: 2,
        marginLeft: 4,
        fontSize: 12,
        color: Colors.error,
    },
    emailReadOnly: {
        fontSize: 13,
        color: Colors.tabIconDefault,
        textAlign: 'center',
        marginTop: 2,
    },
    editActions: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 6,
    },
    cancelBtn: {
        flex: 1,
        height: 46,
        borderRadius: 12,
        backgroundColor: Colors.background_dark,
        alignItems: 'center',
        justifyContent: 'center',
    },
    cancelBtnText: {
        fontSize: 15,
        fontWeight: '600',
        color: Colors.tabIconDefault,
    },
    saveBtn: {
        flex: 1,
        height: 46,
        borderRadius: 12,
        backgroundColor: Colors.tint_dark,
        alignItems: 'center',
        justifyContent: 'center',
    },
    saveBtnText: {
        fontSize: 15,
        fontWeight: '700',
        color: Colors.background_light,
    },
    // Section label
    sectionLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: Colors.tabIconDefault,
        textTransform: 'uppercase',
        letterSpacing: 0.8,
        paddingHorizontal: 4,
        marginBottom: -4,
    },
    // Menu card
    menuCard: {
        backgroundColor: Colors.background,
        borderRadius: 16,
        paddingHorizontal: 16,
        overflow: 'hidden',
    },
    menuItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 14,
        gap: 12,
    },
    menuIconWrap: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: Colors.background_light,
        alignItems: 'center',
        justifyContent: 'center',
    },
    menuText: {
        flex: 1,
        fontSize: 15,
        fontWeight: '500',
        color: Colors.text,
    },
    divider: {
        height: 1,
        backgroundColor: Colors.background_dark,
        marginLeft: 48,
    },
    menuIconWrapDanger: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: '#f5d0d0',
        alignItems: 'center',
        justifyContent: 'center',
    },
    menuTextDanger: {
        flex: 1,
        fontSize: 15,
        fontWeight: '500',
        color: Colors.error,
    },
});
