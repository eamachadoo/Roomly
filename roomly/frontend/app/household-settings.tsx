import React, { useState, useEffect } from 'react';
import {
    View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView,
    ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Fonts } from '../src/constants/theme';
import { householdApi, Household, HouseholdMember } from '../src/api/household';
import { useHousehold } from '../src/context/HouseholdContext';
import AlertModal from '../src/components/AlertModal';
import { INPUT_LIMITS, validateHouseholdName } from '../src/utils/validation';


export default function HouseholdSettingsScreen() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { focusedHousehold, setFocusedHousehold, allHouseholds, setAllHouseholds } = useHousehold();

    const [household, setHousehold] = useState<Household | null>(null);
    const [nameInput, setNameInput] = useState('');
    const [savingName, setSavingName] = useState(false);
    const [removingId, setRemovingId] = useState<number | null>(null);
    const [alert, setAlert] = useState({ visible: false, title: '', message: '' });
    const [confirm, setConfirm] = useState<{ visible: boolean; member: HouseholdMember | null }>({ visible: false, member: null });
    const [showNameError, setShowNameError] = useState(false);
    const [isNameFocused, setIsNameFocused] = useState(false);

    const nameError = showNameError ? validateHouseholdName(nameInput).error : undefined;

    useEffect(() => {
        (async () => {
            const token = await AsyncStorage.getItem('token');
            if (!token || !focusedHousehold) return;
            try {
                const hh = await householdApi.getHousehold(focusedHousehold.id, token);
                setHousehold(hh);
                setNameInput(hh.name);
            } catch (e: any) {
                setAlert({ visible: true, title: 'Error', message: e.message });
            }
        })();
    }, [focusedHousehold]);

    const handleSaveName = async () => {
        const validatedName = validateHouseholdName(nameInput);

        if (validatedName.value !== nameInput) {
            setNameInput(validatedName.value);
        }
        if (validatedName.error) {
            setShowNameError(true);
            setAlert({ visible: true, title: 'Failed to save', message: validatedName.error });
            return;
        }
        setShowNameError(false);

        if (!household) return;
        if (validatedName.value === household.name) { router.back(); return; }
        const token = await AsyncStorage.getItem('token');
        if (!token) return;
        setSavingName(true);
        try {
            const updated = await householdApi.renameHousehold(household.id, validatedName.value, token);
            setHousehold(updated);
            if (focusedHousehold) {
                const next = { ...focusedHousehold, name: validatedName.value };
                setFocusedHousehold(next);
                setAllHouseholds(allHouseholds.map(h => h.id === household.id ? next : h));
            }
            router.back();
        } catch (e: any) {
            setAlert({ visible: true, title: 'Failed to save', message: e.message });
        } finally {
            setSavingName(false);
        }
    };

    const confirmRemove = (member: HouseholdMember) => {
        setConfirm({ visible: true, member });
    };

    const doRemove = async (userId: number) => {
        const token = await AsyncStorage.getItem('token');
        if (!token || !household) return;
        setRemovingId(userId);
        try {
            await householdApi.removeMember(household.id, userId, token);
            setHousehold(prev => prev
                ? { ...prev, members: prev.members.filter(m => m.id !== userId) }
                : prev
            );
        } catch (e: any) {
            setAlert({ visible: true, title: 'Failed to remove', message: e.message });
        } finally {
            setRemovingId(null);
        }
    };

    const members = household?.members ?? [];
    const ownerId = household?.owner_user_id;

    return (
        <View style={styles.screen}>
            <View style={[styles.header, { paddingTop: insets.top }]}>
                <TouchableOpacity
                    style={styles.backBtn}
                    onPress={() => router.back()}
                    activeOpacity={0.7}
                    hitSlop={{ top: 10, bottom: 10, left: 16, right: 16 }}
                >
                    <Ionicons name="arrow-back" size={24} color={Colors.background_light} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Household Settings</Text>
                <TouchableOpacity
                    style={styles.saveBtn}
                    onPress={handleSaveName}
                    disabled={savingName}
                    activeOpacity={0.8}
                >
                    {savingName
                        ? <ActivityIndicator size="small" color={Colors.background_light} />
                        : <Text style={styles.saveBtnText}>Save</Text>
                    }
                </TouchableOpacity>
            </View>

            <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.content}
                keyboardShouldPersistTaps="handled"
            >
                {/* Name section */}
                <View style={styles.section}>
                    <Text style={styles.sectionLabel}>Household Name</Text>
                    <TextInput
                        style={[styles.nameInput, nameError ? styles.nameInputError : null]}
                        value={nameInput}
                        onChangeText={setNameInput}
                        placeholder={isNameFocused ? '' : 'Enter household name'}
                        placeholderTextColor={Colors.tabIconDefault}
                        returnKeyType="done"
                        onSubmitEditing={handleSaveName}
                        onFocus={() => setIsNameFocused(true)}
                        onBlur={() => setIsNameFocused(false)}
                        autoCorrect={false}
                        maxLength={INPUT_LIMITS.householdNameMax}
                    />
                    {nameError && <Text style={styles.fieldError}>{nameError}</Text>}
                </View>

                {/* Members section */}
                <View style={styles.section}>
                    <Text style={styles.sectionLabel}>Members</Text>

                    {members.length === 0 ? (
                        <ActivityIndicator color={Colors.tint_dark} style={{ marginVertical: 16 }} />
                    ) : (
                        members.map(member => {
                            const isOwner = member.id === ownerId;
                            const isRemoving = removingId === member.id;
                            return (
                                <View key={member.id} style={styles.memberCard}>
                                    <Ionicons name="person-circle-outline" size={52} color={Colors.tint_dark} />
                                    <View style={styles.memberInfo}>
                                        <Text style={styles.memberName} numberOfLines={1}>
                                            {member.name || member.email}
                                        </Text>
                                    </View>
                                    {!isOwner ? (
                                        <TouchableOpacity
                                            style={styles.removeBtn}
                                            onPress={() => confirmRemove(member)}
                                            disabled={isRemoving}
                                            activeOpacity={0.7}
                                        >
                                            {isRemoving
                                                ? <ActivityIndicator size="small" color={Colors.error} />
                                                : <Ionicons name="person-remove-outline" size={20} color={Colors.error} />
                                            }
                                        </TouchableOpacity>
                                    ) : (
                                        <View style={[styles.roleBadge, styles.roleBadgeHead]}>
                                            <Text style={[styles.roleText, styles.roleTextHead]}>Head</Text>
                                        </View>
                                    )}
                                </View>
                            );
                        })
                    )}
                </View>
            </ScrollView>

            <AlertModal
                visible={alert.visible}
                title={alert.title}
                message={alert.message}
                onClose={() => setAlert({ ...alert, visible: false })}
            />
            <AlertModal
                visible={confirm.visible}
                title="Remove member"
                message={`Remove ${confirm.member?.name || confirm.member?.email} from the household?`}
                confirmLabel="Remove"
                confirmDanger
                onConfirm={() => confirm.member && doRemove(confirm.member.id)}
                onClose={() => setConfirm({ visible: false, member: null })}
            />
        </View>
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
    },
    headerTitle: {
        flex: 1,
        fontFamily: Fonts.sifonn,
        fontSize: 20,
        color: Colors.background_light,
    },
    saveBtn: {
        paddingHorizontal: 14,
        paddingVertical: 7,
        backgroundColor: 'rgba(255,255,255,0.2)',
        borderRadius: 20,
        minWidth: 60,
        alignItems: 'center',
    },
    saveBtnText: {
        color: Colors.background_light,
        fontWeight: '700',
        fontSize: 14,
    },
    scroll: {
        flex: 1,
    },
    content: {
        padding: 16,
        gap: 16,
    },
    section: {
        backgroundColor: Colors.background,
        borderRadius: 16,
        padding: 16,
        gap: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.06,
        shadowRadius: 4,
        elevation: 2,
    },
    sectionLabel: {
        fontFamily: Fonts.sifonn,
        fontSize: 14,
        color: Colors.text,
        marginBottom: 2,
    },
    nameInput: {
        backgroundColor: Colors.background_light,
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 12,
        fontSize: 16,
        color: Colors.text,
        borderWidth: 1.5,
        borderColor: Colors.icon,
    },
    nameInputError: {
        borderColor: Colors.error,
    },
    fieldError: {
        marginTop: -6,
        marginLeft: 4,
        fontSize: 12,
        color: Colors.error,
    },
    memberCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: Colors.background_light,
        borderRadius: 12,
        padding: 12,
        gap: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 3,
        elevation: 1,
    },
    memberInfo: { flex: 1 },
    memberName: { fontSize: 15, fontWeight: '600', color: Colors.text },
    roleBadge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 8 },
    roleBadgeHead: { backgroundColor: Colors.tint_dark },
    roleText: { fontSize: 13, fontWeight: '600' },
    roleTextHead: { color: Colors.background_light },
    removeBtn: {
        padding: 8,
    },
});
