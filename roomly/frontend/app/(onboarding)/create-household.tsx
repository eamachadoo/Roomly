import React, { useState } from 'react';
import {
    View, Text, TextInput, TouchableOpacity, StyleSheet,
    ActivityIndicator, ScrollView, Modal, Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Colors, Fonts } from '../../src/constants/theme';
import { AuthStyles } from '../../src/styles/AuthStyles';
import { Ionicons } from '@expo/vector-icons';
import AlertModal from '../../src/components/AlertModal';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { householdApi } from '../../src/api/household';
import { choreApi } from '../../src/api/chore';
import { useHousehold } from '../../src/context/HouseholdContext';
import { useAuth } from '../../src/context/AuthContext';
import { COMMON_CHORES, CommonChoreName } from '../../src/constants/chores';
import { CHORE_ICON_LIST, DEFAULT_CHORE_ICON, getChoreImage } from '../../src/constants/choreIcons';
import { INPUT_LIMITS, validateChoreDescription, validateChoreName, validateHouseholdName } from '../../src/utils/validation';

type PresetKey = CommonChoreName;
type EditTarget =
    | { type: 'preset'; key: PresetKey }
    | { type: 'custom'; index: number };
type ChoreOverride = { displayName: string; description: string; difficulty: number; frequency: string; timesPerPeriod: number; icon: string };
type CustomChore   = { name: string; description: string; difficulty: number; frequency: string; timesPerPeriod: number; icon: string };


function getToday(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export default function CreateHousehold() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { setFocusedHousehold, setAllHouseholds, allHouseholds } = useHousehold();
    const { setAuthState } = useAuth();

    const [name, setName] = useState('');
    const [houseType]      = useState('Apartment');
    const [groceries]      = useState(true);
    const [choresEnabled]  = useState(true);
    const [debts]          = useState(true);

    const [selectedPresets, setSelectedPresets] = useState<Map<PresetKey, ChoreOverride>>(new Map());
    const [customChores,    setCustomChores]    = useState<CustomChore[]>([]);

    const [modal, setModal] = useState<{
        visible: boolean;
        choreName: string;
        description: string;
        difficulty: number;
        frequency: string;
        timesPerPeriod: number;
        icon: string;
        editTarget: EditTarget | null;
    }>({ visible: false, choreName: '', description: '', difficulty: 2, frequency: 'WEEKLY', timesPerPeriod: 1, icon: DEFAULT_CHORE_ICON, editTarget: null });

    const [isLoading, setIsLoading] = useState(false);
    const [showErrors, setShowErrors] = useState(false);
    const [showModalErrors, setShowModalErrors] = useState(false);
    const [focusedField, setFocusedField] = useState<'householdName' | 'choreName' | 'choreDescription' | null>(null);
    const [alert, setAlert] = useState({ visible: false, title: '', message: '' });

    const householdNameError = showErrors ? validateHouseholdName(name).error : undefined;
    const modalChoreNameError = showModalErrors ? validateChoreName(modal.choreName).error : undefined;
    const modalDescriptionError = showModalErrors ? validateChoreDescription(modal.description).error : undefined;

    const togglePreset = (chore: typeof COMMON_CHORES[number]) => {
        setSelectedPresets(prev => {
            const next = new Map(prev);
            if (next.has(chore.name)) {
                next.delete(chore.name);
            } else {
                next.set(chore.name, { displayName: chore.name, description: '', difficulty: chore.difficulty, frequency: chore.frequency, timesPerPeriod: chore.timesPerPeriod, icon: chore.iconName });
            }
            return next;
        });
    };

    const openAddModal = () => {
        setShowModalErrors(false);
        setFocusedField(null);
        setModal({ visible: true, choreName: '', description: '', difficulty: 2, frequency: 'WEEKLY', timesPerPeriod: 1, icon: DEFAULT_CHORE_ICON, editTarget: null });
    };

    const openEditPreset = (chore: typeof COMMON_CHORES[number]) => {
        const current = selectedPresets.get(chore.name);
        setShowModalErrors(false);
        setFocusedField(null);
        setModal({
            visible: true,
            choreName:      current?.displayName   ?? chore.name,
            description:    current?.description   ?? '',
            difficulty:     current?.difficulty    ?? chore.difficulty,
            frequency:      current?.frequency      ?? chore.frequency,
            timesPerPeriod: current?.timesPerPeriod ?? chore.timesPerPeriod,
            icon:           current?.icon          ?? DEFAULT_CHORE_ICON,
            editTarget:     { type: 'preset', key: chore.name },
        });
    };

    const openEditCustom = (index: number) => {
        const c = customChores[index];
        setShowModalErrors(false);
        setFocusedField(null);
        setModal({ visible: true, choreName: c.name, description: c.description, difficulty: c.difficulty, frequency: c.frequency, timesPerPeriod: c.timesPerPeriod, icon: c.icon, editTarget: { type: 'custom', index } });
    };

    const handleModalSave = () => {
        const validatedName = validateChoreName(modal.choreName);
        const validatedDescription = validateChoreDescription(modal.description);

        if (validatedName.value !== modal.choreName || validatedDescription.value !== modal.description) {
            setModal(m => ({
                ...m,
                choreName: validatedName.value,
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

        const trimmedName = validatedName.value;
        const trimmedDesc = validatedDescription.value;
        const { frequency, timesPerPeriod, icon } = modal;

        if (modal.editTarget === null) {
            setCustomChores(prev => [...prev, { name: trimmedName, description: trimmedDesc, difficulty: modal.difficulty, frequency, timesPerPeriod, icon }]);
        } else if (modal.editTarget.type === 'preset') {
            const key = modal.editTarget.key;
            setSelectedPresets(prev => {
                const next = new Map(prev);
                next.set(key, { displayName: trimmedName, description: trimmedDesc, difficulty: modal.difficulty, frequency, timesPerPeriod, icon });
                return next;
            });
        } else {
            const idx = modal.editTarget.index;
            setCustomChores(prev => prev.map((c, i) =>
                i === idx ? { name: trimmedName, description: trimmedDesc, difficulty: modal.difficulty, frequency, timesPerPeriod, icon } : c
            ));
        }

        setModal(m => ({ ...m, visible: false }));
    };

    const handleCreate = async () => {
        const validatedName = validateHouseholdName(name);

        if (validatedName.value !== name) {
            setName(validatedName.value);
        }

        if (validatedName.error) {
            setShowErrors(true);
            setAlert({
                visible: true,
                title: validatedName.value ? 'Invalid Household Name' : 'Household Name Required',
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
            const { household } = await householdApi.createHousehold(validatedName.value, houseType, groceries, choresEnabled, debts, token);
            await AsyncStorage.setItem('focused_household_id', String(household.id));
            await AsyncStorage.setItem(`household_access_date_${household.id}`, getToday());
            setFocusedHousehold(household);
            setAllHouseholds([...allHouseholds, household]);

            const allChores = [
                ...Array.from(selectedPresets.values()).map(v => ({ name: v.displayName, description: v.description, difficulty: v.difficulty, frequency: v.frequency, timesPerPeriod: v.timesPerPeriod, icon: v.icon })),
                ...customChores,
            ];
            if (allChores.length > 0) {
                await Promise.allSettled(
                    allChores.map(c => choreApi.createChore(household.id, c.name, c.difficulty, token, c.description, c.frequency, c.timesPerPeriod, c.icon))
                );
            }

            setAuthState({ hasHousehold: true });
            router.replace('/(tabs)/home');
        } catch (err: any) {
            setAlert({ visible: true, title: 'Failed to Create', message: err.message });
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
                <Text style={styles.title}>Create a Household</Text>
            </View>

            <View style={styles.body}>
                {/* Household name */}
                <View style={AuthStyles.inputGroup}>
                    <Text style={AuthStyles.label}>Household Name</Text>
                    <TextInput
                        style={[AuthStyles.input, householdNameError ? { borderColor: Colors.error } : null]}
                        placeholder={focusedField === 'householdName' ? '' : '...'}
                        value={name}
                        onChangeText={setName}
                        onFocus={() => setFocusedField('householdName')}
                        onBlur={() => setFocusedField(null)}
                        autoCorrect={false}
                        maxLength={INPUT_LIMITS.householdNameMax}
                    />
                    {householdNameError && <Text style={AuthStyles.fieldError}>{householdNameError}</Text>}
                </View>

                {/* Chores section — fixed height, internal scroll */}
                <View style={styles.section}>
                    <Text style={styles.sectionLabel}>Chores</Text>
                    <Text style={styles.sectionSub}>Select chores your household will manage</Text>

                    <ScrollView
                        style={styles.choreScroll}
                        contentContainerStyle={styles.choreScrollContent}
                        showsVerticalScrollIndicator={false}
                        nestedScrollEnabled
                    >
                        <View style={styles.choreList}>
                            {COMMON_CHORES.map(chore => {
                                const selected    = selectedPresets.has(chore.name);
                                const override    = selectedPresets.get(chore.name);
                                const displayName = override?.displayName ?? chore.name;

                                return (
                                    <View key={chore.name} style={[styles.choreRow, selected && styles.choreRowSelected]}>
                                        <TouchableOpacity
                                            style={styles.choreRowLeft}
                                            onPress={() => togglePreset(chore)}
                                            activeOpacity={0.7}
                                        >
                                            <View style={[styles.choreCheck, selected && styles.choreCheckSelected]}>
                                                {selected && <Ionicons name="checkmark" size={14} color={Colors.background_light} />}
                                            </View>
                                            <View style={[styles.choreIconBg, selected && styles.choreIconBgSelected]}>
                                                <Image
                                                    source={chore.image}
                                                    style={[styles.choreIcon, { tintColor: selected ? Colors.background_light : Colors.tint_dark }]}
                                                    resizeMode="contain"
                                                />
                                            </View>
                                            <View style={styles.choreInfo}>
                                                <Text style={[styles.choreName, selected && styles.choreNameSelected]} numberOfLines={1}>
                                                    {displayName}
                                                </Text>
                                            </View>
                                        </TouchableOpacity>
                                        {selected && (
                                            <TouchableOpacity
                                                style={styles.rowAction}
                                                onPress={() => openEditPreset(chore)}
                                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                            >
                                                <Ionicons name="pencil-outline" size={17} color={Colors.tint_dark} />
                                            </TouchableOpacity>
                                        )}
                                    </View>
                                );
                            })}
                        </View>

                        {customChores.length > 0 && (
                            <View style={[styles.choreList, { marginTop: 8 }]}>
                                {customChores.map((c, i) => (
                                    <View key={i} style={[styles.choreRow, styles.choreRowSelected]}>
                                        <View style={styles.choreRowLeft}>
                                            <View style={[styles.choreCheck, styles.choreCheckSelected]}>
                                                <Ionicons name="checkmark" size={14} color={Colors.background_light} />
                                            </View>
                                            <View style={[styles.choreIconBg, styles.choreIconBgSelected]}>
                                                <Image
                                                    source={getChoreImage(c.icon)}
                                                    style={[styles.choreIcon, { tintColor: Colors.background_light }]}
                                                    resizeMode="contain"
                                                />
                                            </View>
                                            <View style={styles.choreInfo}>
                                                <Text style={[styles.choreName, styles.choreNameSelected]} numberOfLines={1}>{c.name}</Text>
                                            </View>
                                        </View>
                                        <View style={styles.rowActions}>
                                            <TouchableOpacity
                                                onPress={() => openEditCustom(i)}
                                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                            >
                                                <Ionicons name="pencil-outline" size={17} color={Colors.tint_dark} />
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                onPress={() => setCustomChores(prev => prev.filter((_, j) => j !== i))}
                                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                            >
                                                <Ionicons name="close" size={17} color={Colors.tabIconDefault} />
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                ))}
                            </View>
                        )}

                        <TouchableOpacity style={styles.addCustomButton} onPress={openAddModal} activeOpacity={0.7}>
                            <Ionicons name="add-circle-outline" size={20} color={Colors.tint_dark} />
                            <Text style={styles.addCustomText}>Add Custom Chore</Text>
                        </TouchableOpacity>
                    </ScrollView>
                </View>

                {/* Create button pinned at bottom */}
                <TouchableOpacity
                    style={[AuthStyles.loginButton, { marginTop: 16 }]}
                    onPress={handleCreate}
                    activeOpacity={0.8}
                    disabled={isLoading}
                >
                    {isLoading
                        ? <ActivityIndicator color="#fff" />
                        : <Text style={AuthStyles.loginButtonText}>Create</Text>
                    }
                </TouchableOpacity>
            </View>

            {/* Add / Edit modal */}
            <Modal
                visible={modal.visible}
                transparent
                animationType="fade"
                statusBarTranslucent
                onRequestClose={() => setModal(m => ({ ...m, visible: false }))}
            >
                <TouchableOpacity
                    style={styles.modalOverlay}
                    activeOpacity={1}
                    onPress={() => setModal(m => ({ ...m, visible: false }))}
                >
                    <TouchableOpacity style={styles.modalCard} activeOpacity={1}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>
                                {modal.editTarget ? 'Edit Chore' : 'New Chore'}
                            </Text>
                            <TouchableOpacity
                                onPress={() => setModal(m => ({ ...m, visible: false }))}
                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            >
                                <Ionicons name="close" size={22} color={Colors.tabIconDefault} />
                            </TouchableOpacity>
                        </View>

                        <Text style={styles.modalLabel}>Name</Text>
                        <TextInput
                            style={[
                                AuthStyles.input,
                                styles.modalInput,
                                modalChoreNameError ? styles.modalInputError : null,
                                { marginBottom: modalChoreNameError ? 4 : 16 },
                            ]}
                            placeholder={focusedField === 'choreName' ? '' : 'Chore name...'}
                            placeholderTextColor={Colors.tabIconDefault}
                            value={modal.choreName}
                            onChangeText={v => setModal(m => ({ ...m, choreName: v }))}
                            onFocus={() => setFocusedField('choreName')}
                            onBlur={() => setFocusedField(null)}
                            autoFocus
                            maxLength={INPUT_LIMITS.choreNameMax}
                        />
                        {modalChoreNameError && <Text style={styles.modalError}>{modalChoreNameError}</Text>}

                        <Text style={styles.modalLabel}>
                            Description <Text style={styles.modalLabelOptional}>(optional)</Text>
                        </Text>
                        <TextInput
                            style={[
                                AuthStyles.input,
                                styles.modalInput,
                                styles.descriptionInput,
                                modalDescriptionError ? styles.modalInputError : null,
                                { marginBottom: modalDescriptionError ? 4 : 20 },
                            ]}
                            placeholder={focusedField === 'choreDescription' ? '' : 'Add a note...'}
                            placeholderTextColor={Colors.tabIconDefault}
                            value={modal.description}
                            onChangeText={v => setModal(m => ({ ...m, description: v }))}
                            onFocus={() => setFocusedField('choreDescription')}
                            onBlur={() => setFocusedField(null)}
                            multiline
                            numberOfLines={2}
                            maxLength={INPUT_LIMITS.choreDescriptionMax}
                        />
                        {modalDescriptionError && <Text style={styles.modalError}>{modalDescriptionError}</Text>}

                        <Text style={styles.modalLabel}>Icon</Text>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 16 }}>
                            <View style={styles.iconPickerRow}>
                                {CHORE_ICON_LIST.map(item => (
                                    <TouchableOpacity
                                        key={item.name}
                                        style={[styles.iconPickerItem, modal.icon === item.name && styles.iconPickerItemSelected]}
                                        onPress={() => setModal(m => ({ ...m, icon: item.name }))}
                                        activeOpacity={0.7}
                                    >
                                        <Image
                                            source={item.image}
                                            style={[styles.iconPickerImg, { tintColor: modal.icon === item.name ? Colors.background_light : Colors.tint_dark }]}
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
                                    style={[styles.freqPill, modal.frequency === f && styles.freqPillActive]}
                                    onPress={() => setModal(m => ({
                                        ...m,
                                        frequency: f,
                                        timesPerPeriod: f === 'WEEKLY' ? m.timesPerPeriod : 1,
                                    }))}
                                    activeOpacity={0.7}
                                >
                                    <Text style={[styles.freqPillText, modal.frequency === f && styles.freqPillTextActive]}>
                                        {f.charAt(0) + f.slice(1).toLowerCase()}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        {modal.frequency === 'WEEKLY' && (
                            <>
                                <Text style={[styles.modalLabel, { marginTop: 16 }]}>Times per week</Text>
                                <View style={styles.timesRow}>
                                    {[1, 2, 3, 4, 5, 6, 7].map(n => (
                                        <TouchableOpacity
                                            key={n}
                                            style={[styles.timesPill, modal.timesPerPeriod === n && styles.timesPillActive]}
                                            onPress={() => setModal(m => ({ ...m, timesPerPeriod: n }))}
                                            activeOpacity={0.7}
                                        >
                                            <Text style={[styles.timesPillText, modal.timesPerPeriod === n && styles.timesPillTextActive]}>
                                                {n}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            </>
                        )}

                        <TouchableOpacity
                            style={[AuthStyles.loginButton, { marginTop: 24 }]}
                            onPress={handleModalSave}
                            activeOpacity={0.8}
                        >
                            <Text style={AuthStyles.loginButtonText}>
                                {modal.editTarget ? 'Save' : 'Add'}
                            </Text>
                        </TouchableOpacity>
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
    container: {
        flex: 1,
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
        padding: 24,
        paddingTop: 28,
        paddingBottom: 32,
    },
    section: {
        flex: 1,
        marginTop: 24,
        padding: 12,
        backgroundColor: Colors.background,
        borderRadius: 12,

    },
    sectionLabel: {
        fontSize: 16,
        fontWeight: '700',
        color: Colors.text,
        marginBottom: 2,
    },
    sectionSub: {
        fontSize: 12,
        color: Colors.tabIconDefault,
        marginBottom: 12,
    },
    choreScroll: {
        flex: 1,
    },
    choreScrollContent: {
        gap: 0,
        paddingHorizontal: 4,
        paddingVertical: 4,
    },
    choreList: {
        gap: 8,
    },
    choreRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: Colors.background_light,
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderWidth: 1.5,
        borderColor: 'transparent',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.06,
        shadowRadius: 4,
        elevation: 2,
    },
    choreRowSelected: {
        borderColor: Colors.tint_dark,
    },
    choreRowLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
        gap: 12,
    },
    choreCheck: {
        width: 22,
        height: 22,
        borderRadius: 6,
        borderWidth: 1.5,
        borderColor: Colors.background_dark,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: Colors.background_light,
    },
    choreCheckSelected: {
        backgroundColor: Colors.tint_dark,
        borderColor: Colors.tint_dark,
    },
    choreIconBg: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: Colors.background_dark,
        alignItems: 'center',
        justifyContent: 'center',
    },
    choreIconBgSelected: {
        backgroundColor: Colors.tint_dark,
    },
    choreIcon: {
        width: 20,
        height: 20,
    },
    choreInfo: {
        gap: 5,
        flex: 1,
    },
    choreName: {
        fontSize: 14,
        fontWeight: '500',
        color: Colors.text,
    },
    choreNameSelected: {
        fontWeight: '600',
        color: Colors.tint_dark,
    },
    rowAction: {
        padding: 6,
        marginLeft: 8,
    },
    rowActions: {
        flexDirection: 'row',
        gap: 12,
        marginLeft: 8,
    },
    addCustomButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginTop: 12,
        paddingHorizontal: 14,
        paddingVertical: 14,
        borderRadius: 14,
        borderWidth: 1.5,
        borderColor: Colors.tint_dark,
        borderStyle: 'dashed',
        backgroundColor: Colors.background_light,
    },
    addCustomText: {
        fontSize: 14,
        fontWeight: '500',
        color: Colors.tint_dark,
    },
    iconPickerRow: {
        flexDirection: 'row',
        gap: 8,
        paddingVertical: 4,
    },
    iconPickerItem: {
        width: 44,
        height: 44,
        borderRadius: 10,
        backgroundColor: Colors.background_dark,
        alignItems: 'center',
        justifyContent: 'center',
    },
    iconPickerItemSelected: {
        backgroundColor: Colors.tint_dark,
    },
    iconPickerImg: {
        width: 24,
        height: 24,
    },
    // Modal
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
    modalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 16,
    },
    modalTitle: {
        fontFamily: Fonts.sifonn,
        fontSize: 20,
        color: Colors.text,
    },
    modalLabel: {
        fontSize: 14,
        fontWeight: '600',
        color: Colors.text,
        marginBottom: 8,
    },
    modalLabelOptional: {
        fontSize: 12,
        fontWeight: '400',
        color: Colors.tabIconDefault,
    },
    descriptionInput: {
        height: 70,
        textAlignVertical: 'top',
        paddingTop: 12,
    },
    freqRow: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 4,
    },
    freqPill: {
        flex: 1,
        paddingVertical: 8,
        borderRadius: 10,
        alignItems: 'center',
        backgroundColor: Colors.background_dark,
    },
    freqPillActive: {
        backgroundColor: Colors.tint_dark,
    },
    freqPillText: {
        fontSize: 13,
        fontWeight: '600',
        color: Colors.tabIconDefault,
    },
    freqPillTextActive: {
        color: Colors.background_light,
    },
    timesRow: {
        flexDirection: 'row',
        gap: 6,
    },
    timesPill: {
        flex: 1,
        paddingVertical: 8,
        borderRadius: 10,
        alignItems: 'center',
        backgroundColor: Colors.background_dark,
    },
    timesPillActive: {
        backgroundColor: Colors.tint_dark,
    },
    timesPillText: {
        fontSize: 13,
        fontWeight: '600',
        color: Colors.tabIconDefault,
    },
    timesPillTextActive: {
        color: Colors.background_light,
    },
});
