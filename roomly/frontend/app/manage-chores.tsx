import React, { useEffect, useState } from 'react';
import {
    View, Text, ScrollView, StyleSheet, ActivityIndicator,
    TouchableOpacity, Modal, TextInput, Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { Colors, Fonts } from '../src/constants/theme';
import { AuthStyles } from '../src/styles/AuthStyles';
import { choreApi, Chore } from '../src/api/chore';
import { useHousehold } from '../src/context/HouseholdContext';
import AlertModal from '../src/components/AlertModal';
import { CHORE_ICON_LIST, DEFAULT_CHORE_ICON, getChoreImage } from '../src/constants/choreIcons';
import { INPUT_LIMITS, validateChoreDescription, validateChoreName } from '../src/utils/validation';

function getCurrentWeek(): string {
    const now = new Date();
    const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    const day = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - day);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
    return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}


export default function ManageChoresScreen() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { focusedHousehold } = useHousehold();
    const [chores, setChores] = useState<Chore[]>([]);
    const [loading, setLoading] = useState(true);

    const [choreModal, setChoreModal] = useState<{
        visible: boolean;
        name: string;
        description: string;
        difficulty: number;
        frequency: string;
        timesPerPeriod: number;
        icon: string;
        editId: number | null;
    }>({ visible: false, name: '', description: '', difficulty: 2, frequency: 'WEEKLY', timesPerPeriod: 1, icon: DEFAULT_CHORE_ICON, editId: null });
    const [savingChore, setSavingChore] = useState(false);
    const [deletingChore, setDeletingChore] = useState(false);
    const [showModalErrors, setShowModalErrors] = useState(false);
    const [focusedField, setFocusedField] = useState<'choreName' | 'choreDescription' | null>(null);
    const [alert, setAlert] = useState({ visible: false, title: '', message: '' });

    const choreNameError = showModalErrors ? validateChoreName(choreModal.name).error : undefined;
    const choreDescriptionError = showModalErrors ? validateChoreDescription(choreModal.description).error : undefined;

    useEffect(() => {
        const load = async () => {
            const token = await AsyncStorage.getItem('token');
            if (!token || !focusedHousehold) return;
            try {
                const ch = await choreApi.getHouseholdChores(focusedHousehold.id, token);
                setChores(ch);
            } finally {
                setLoading(false);
            }
        };
        load();
    }, [focusedHousehold]);

    const openAddChore = () => {
        setShowModalErrors(false);
        setFocusedField(null);
        setChoreModal({ visible: true, name: '', description: '', difficulty: 2, frequency: 'WEEKLY', timesPerPeriod: 1, icon: DEFAULT_CHORE_ICON, editId: null });
    };

    const openEditChore = (chore: Chore) => {
        setShowModalErrors(false);
        setFocusedField(null);
        setChoreModal({ visible: true, name: chore.name, description: chore.description ?? '', difficulty: chore.difficulty, frequency: chore.frequency || 'WEEKLY', timesPerPeriod: chore.times_per_period || 1, icon: chore.icon || DEFAULT_CHORE_ICON, editId: chore.id });
    };

    const closeChoreModal = () => {
        setShowModalErrors(false);
        setFocusedField(null);
        setChoreModal(m => ({ ...m, visible: false }));
    };

    const handleSaveChore = async () => {
        const validatedName = validateChoreName(choreModal.name);
        const validatedDescription = validateChoreDescription(choreModal.description);

        if (validatedName.value !== choreModal.name || validatedDescription.value !== choreModal.description) {
            setChoreModal(m => ({
                ...m,
                name: validatedName.value,
                description: validatedDescription.value,
            }));
        }

        const validationError = validatedName.error ?? validatedDescription.error;
        if (validationError) {
            setShowModalErrors(true);
            setAlert({ visible: true, title: 'Invalid Chore', message: validationError });
            return;
        }
        setShowModalErrors(false);

        const token = await AsyncStorage.getItem('token');
        if (!token || !focusedHousehold) return;

        setSavingChore(true);
        try {
            if (choreModal.editId === null) {
                const created = await choreApi.createChore(
                    focusedHousehold.id, validatedName.value, choreModal.difficulty, token, validatedDescription.value, choreModal.frequency, choreModal.timesPerPeriod, choreModal.icon
                );
                setChores(prev => [...prev, created]);
                choreApi.generateSchedule(focusedHousehold.id, getCurrentWeek(), token).catch(() => {});
            } else {
                const updated = await choreApi.updateChore(
                    focusedHousehold.id, choreModal.editId, validatedName.value, choreModal.difficulty, token, validatedDescription.value, choreModal.frequency, choreModal.timesPerPeriod, choreModal.icon
                );
                setChores(prev => prev.map(c => c.id === choreModal.editId ? updated : c));
            }
            closeChoreModal();
        } catch (err: any) {
            setAlert({ visible: true, title: 'Error', message: err.message });
        } finally {
            setSavingChore(false);
        }
    };

    const handleDeleteChore = async () => {
        if (!choreModal.editId) return;
        const token = await AsyncStorage.getItem('token');
        if (!token || !focusedHousehold) return;

        setDeletingChore(true);
        try {
            await choreApi.deleteChore(focusedHousehold.id, choreModal.editId, token);
            setChores(prev => prev.filter(c => c.id !== choreModal.editId));
            setChoreModal(m => ({ ...m, visible: false }));
            choreApi.generateSchedule(focusedHousehold.id, getCurrentWeek(), token).catch(() => {});
        } catch (err: any) {
            setAlert({ visible: true, title: 'Error', message: err.message });
        } finally {
            setDeletingChore(false);
        }
    };

    return (
        <View style={{ flex: 1, backgroundColor: Colors.background_light }}>
            {/* Header */}
            <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
                <TouchableOpacity onPress={() => router.back()} style={styles.headerBtn} activeOpacity={0.7}>
                    <Ionicons name="chevron-back" size={28} color={Colors.tint_dark} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Chores</Text>
                <TouchableOpacity onPress={openAddChore} style={styles.headerBtn} activeOpacity={0.7}>
                    <Ionicons name="add" size={28} color={Colors.tint_dark} />
                </TouchableOpacity>
            </View>

            {loading ? (
                <View style={styles.centered}>
                    <ActivityIndicator size="large" color={Colors.tint_dark} />
                </View>
            ) : chores.length === 0 ? (
                <View style={styles.emptyState}>
                    <Ionicons name="list-outline" size={48} color={Colors.background_dark} />
                    <Text style={styles.emptyTitle}>No chores yet</Text>
                    <Text style={styles.emptySubtitle}>Tap + to add your first chore</Text>
                </View>
            ) : (
                <ScrollView contentContainerStyle={styles.content}>
                    {chores.map(chore => (
                        <TouchableOpacity
                            key={chore.id}
                            style={styles.choreCard}
                            onPress={() => openEditChore(chore)}
                            activeOpacity={0.8}
                        >
                            <View style={styles.choreIconBg}>
                                <Image
                                    source={getChoreImage(chore.icon)}
                                    style={{ width: 22, height: 22, tintColor: Colors.background_light }}
                                    resizeMode="contain"
                                />
                            </View>
                            <View style={styles.choreInfo}>
                                <Text style={styles.choreName}>{chore.name}</Text>
                                {!!chore.description && (
                                    <Text style={styles.choreDesc} numberOfLines={1}>{chore.description}</Text>
                                )}
                                <View style={styles.choreMetaRow}>
                                    <Text style={styles.choreFreq}>
                                        {chore.frequency === 'DAILY' ? 'Daily' :
                                         chore.frequency === 'MONTHLY' ? 'Monthly' :
                                         chore.times_per_period === 1 ? 'Weekly' : `${chore.times_per_period}× per week`}
                                    </Text>
                                    {chore.duration_minutes > 0 && (
                                        <Text style={styles.choreDuration}>
                                            {chore.duration_minutes < 60
                                                ? `~${chore.duration_minutes}m`
                                                : `~${Math.round(chore.duration_minutes / 60)}h`}
                                        </Text>
                                    )}
                                </View>
                            </View>
                            <Ionicons name="chevron-forward" size={18} color={Colors.tabIconDefault} />
                        </TouchableOpacity>
                    ))}
                </ScrollView>
            )}

            {/* Add / Edit modal */}
            <Modal
                visible={choreModal.visible}
                transparent
                animationType="fade"
                statusBarTranslucent
                onRequestClose={closeChoreModal}
            >
                <TouchableOpacity
                    style={styles.modalOverlay}
                    activeOpacity={1}
                    onPress={closeChoreModal}
                >
                    <TouchableOpacity style={styles.modalCard} activeOpacity={1}>
                        <Text style={styles.modalTitle}>
                            {choreModal.editId ? 'Edit Chore' : 'New Chore'}
                        </Text>

                        <Text style={styles.modalLabel}>Name</Text>
                        <TextInput
                            style={[
                                AuthStyles.input,
                                styles.modalInput,
                                choreNameError ? styles.modalInputError : null,
                                { marginBottom: choreNameError ? 4 : 16 },
                            ]}
                            placeholder={focusedField === 'choreName' ? '' : 'Chore name...'}
                            placeholderTextColor={Colors.tabIconDefault}
                            value={choreModal.name}
                            onChangeText={v => setChoreModal(m => ({ ...m, name: v }))}
                            onFocus={() => setFocusedField('choreName')}
                            onBlur={() => setFocusedField(null)}
                            autoFocus
                            maxLength={INPUT_LIMITS.choreNameMax}
                        />
                        {choreNameError && <Text style={styles.modalError}>{choreNameError}</Text>}

                        <Text style={styles.modalLabel}>
                            Description <Text style={styles.modalLabelOptional}>(optional)</Text>
                        </Text>
                        <TextInput
                            style={[
                                AuthStyles.input,
                                styles.modalInput,
                                styles.descInput,
                                choreDescriptionError ? styles.modalInputError : null,
                                { marginBottom: choreDescriptionError ? 4 : 20 },
                            ]}
                            placeholder={focusedField === 'choreDescription' ? '' : 'Add a note...'}
                            placeholderTextColor={Colors.tabIconDefault}
                            value={choreModal.description}
                            onChangeText={v => setChoreModal(m => ({ ...m, description: v }))}
                            onFocus={() => setFocusedField('choreDescription')}
                            onBlur={() => setFocusedField(null)}
                            multiline
                            numberOfLines={2}
                            maxLength={INPUT_LIMITS.choreDescriptionMax}
                        />
                        {choreDescriptionError && <Text style={styles.modalError}>{choreDescriptionError}</Text>}

                        <Text style={styles.modalLabel}>Icon</Text>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 16 }}>
                            <View style={styles.iconPickerRow}>
                                {CHORE_ICON_LIST.map(item => (
                                    <TouchableOpacity
                                        key={item.name}
                                        style={[styles.iconPickerItem, choreModal.icon === item.name && styles.iconPickerItemSelected]}
                                        onPress={() => setChoreModal(m => ({ ...m, icon: item.name }))}
                                        activeOpacity={0.7}
                                    >
                                        <Image
                                            source={item.image}
                                            style={[styles.iconPickerImg, { tintColor: choreModal.icon === item.name ? Colors.background_light : Colors.tint_dark }]}
                                            resizeMode="contain"
                                        />
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </ScrollView>

                        <Text style={styles.modalLabel}>Frequency</Text>
                        <View style={styles.freqRow}>
                            {(['DAILY', 'WEEKLY', 'MONTHLY'] as const).map(f => (
                                <TouchableOpacity
                                    key={f}
                                    style={[styles.freqPill, choreModal.frequency === f && styles.freqPillActive]}
                                    onPress={() => setChoreModal(m => ({
                                        ...m,
                                        frequency: f,
                                        timesPerPeriod: f === 'WEEKLY' ? m.timesPerPeriod : 1,
                                    }))}
                                    activeOpacity={0.7}
                                >
                                    <Text style={[styles.freqPillText, choreModal.frequency === f && styles.freqPillTextActive]}>
                                        {f.charAt(0) + f.slice(1).toLowerCase()}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        {choreModal.frequency === 'WEEKLY' && (
                            <>
                                <Text style={[styles.modalLabel, { marginTop: 16 }]}>Times per week</Text>
                                <View style={styles.timesRow}>
                                    {[1, 2, 3, 4, 5, 6, 7].map(n => (
                                        <TouchableOpacity
                                            key={n}
                                            style={[styles.timesPill, choreModal.timesPerPeriod === n && styles.timesPillActive]}
                                            onPress={() => setChoreModal(m => ({ ...m, timesPerPeriod: n }))}
                                            activeOpacity={0.7}
                                        >
                                            <Text style={[styles.timesPillText, choreModal.timesPerPeriod === n && styles.timesPillTextActive]}>
                                                {n}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            </>
                        )}

                        <TouchableOpacity
                            style={[AuthStyles.loginButton, { marginTop: 24 }]}
                            onPress={handleSaveChore}
                            activeOpacity={0.8}
                            disabled={savingChore}
                        >
                            {savingChore
                                ? <ActivityIndicator color="#fff" />
                                : <Text style={AuthStyles.loginButtonText}>
                                    {choreModal.editId ? 'Save' : 'Add'}
                                </Text>
                            }
                        </TouchableOpacity>

                        {choreModal.editId !== null && (
                            <TouchableOpacity
                                style={styles.deleteButton}
                                onPress={handleDeleteChore}
                                activeOpacity={0.8}
                                disabled={deletingChore}
                            >
                                {deletingChore
                                    ? <ActivityIndicator color={Colors.error} />
                                    : <>
                                        <Ionicons name="trash-outline" size={16} color={Colors.error} />
                                        <Text style={styles.deleteButtonText}>Delete Chore</Text>
                                    </>
                                }
                            </TouchableOpacity>
                        )}
                    </TouchableOpacity>
                </TouchableOpacity>
            </Modal>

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
    centered: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 12,
        paddingBottom: 12,
        backgroundColor: Colors.background_light,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: Colors.background_dark,
    },
    headerBtn: { padding: 4, width: 40 },
    headerTitle: {
        fontFamily: Fonts.sifonn,
        fontSize: 20,
        color: Colors.text,
    },
    content: {
        padding: 16,
        paddingBottom: 32,
        gap: 10,
    },
    emptyState: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    emptyTitle: { fontSize: 16, fontWeight: '600', color: Colors.text },
    emptySubtitle: { fontSize: 14, color: Colors.tabIconDefault },
    choreCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: Colors.background,
        borderRadius: 12,
        padding: 12,
        gap: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 3,
        elevation: 1,
    },
    choreIconBg: {
        width: 40,
        height: 40,
        borderRadius: 10,
        backgroundColor: Colors.tint_dark,
        alignItems: 'center',
        justifyContent: 'center',
    },
    choreInfo: { flex: 1, gap: 4 },
    choreName: { fontSize: 14, fontWeight: '600', color: Colors.text },
    choreDesc: { fontSize: 12, color: Colors.tabIconDefault },
    choreMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    choreFreq: { fontSize: 11, color: Colors.tint_dark, fontWeight: '500' },
    choreDuration: { fontSize: 11, color: Colors.tabIconDefault, fontWeight: '500' },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        padding: 28,
    },
    modalCard: {
        backgroundColor: Colors.background,
        borderRadius: 20,
        padding: 24,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 12,
        elevation: 8,
    },
    modalInput: {
        backgroundColor: Colors.background_light,
        borderWidth: 0,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.08,
        shadowRadius: 4,
        elevation: 2,
    },
    modalInputError: {
        borderWidth: 1.5,
        borderColor: Colors.error,
    },
    modalError: {
        marginLeft: 4,
        marginBottom: 12,
        fontSize: 12,
        color: Colors.error,
    },
    modalTitle: {
        fontFamily: Fonts.sifonn,
        fontSize: 20,
        color: Colors.text,
        marginBottom: 16,
    },
    modalLabel: { fontSize: 14, fontWeight: '600', color: Colors.text, marginBottom: 8 },
    modalLabelOptional: { fontSize: 12, fontWeight: '400', color: Colors.tabIconDefault },
    descInput: { height: 70, textAlignVertical: 'top', paddingTop: 12 },
    freqRow: { flexDirection: 'row', gap: 8, marginBottom: 4 },
    freqPill: { flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center', backgroundColor: Colors.background_dark },
    freqPillActive: { backgroundColor: Colors.tint_dark },
    freqPillText: { fontSize: 13, fontWeight: '600', color: Colors.tabIconDefault },
    freqPillTextActive: { color: Colors.background_light },
    timesRow: { flexDirection: 'row', gap: 6 },
    timesPill: { flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center', backgroundColor: Colors.background_dark },
    timesPillActive: { backgroundColor: Colors.tint_dark },
    timesPillText: { fontSize: 13, fontWeight: '600', color: Colors.tabIconDefault },
    timesPillTextActive: { color: Colors.background_light },
    deleteButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        marginTop: 12,
        paddingVertical: 12,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: Colors.error,
    },
    deleteButtonText: { fontSize: 14, fontWeight: '600', color: Colors.error },
    iconPickerRow: { flexDirection: 'row', gap: 8, paddingVertical: 4 },
    iconPickerItem: {
        width: 44, height: 44, borderRadius: 10,
        backgroundColor: Colors.background_dark,
        alignItems: 'center', justifyContent: 'center',
    },
    iconPickerItemSelected: { backgroundColor: Colors.tint_dark },
    iconPickerImg: { width: 24, height: 24 },
});
