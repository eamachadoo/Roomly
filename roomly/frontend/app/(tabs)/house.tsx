import React, { useEffect, useRef, useState } from 'react';
import {
    View, Text, ScrollView, StyleSheet, ActivityIndicator,
    TouchableOpacity, Modal, TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Colors, Fonts } from '../../src/constants/theme';
import { AuthStyles } from '../../src/styles/AuthStyles';
import { householdApi, Household, HouseholdMember } from '../../src/api/household';
import { choreApi, Chore } from '../../src/api/chore';
import { useHousehold } from '../../src/context/HouseholdContext';
import AlertModal from '../../src/components/AlertModal';

// ─── sub-components ──────────────────────────────────────────────────────────

function DifficultyDots({ value }: { value: number }) {
    return (
        <View style={{ flexDirection: 'row', gap: 4 }}>
            {[1, 2, 3, 4, 5].map(d => (
                <View
                    key={d}
                    style={{
                        width: 7, height: 7, borderRadius: 3.5,
                        backgroundColor: d <= value ? Colors.tint_dark : Colors.background_dark,
                    }}
                />
            ))}
        </View>
    );
}

function MemberCard({ member, isHead }: { member: HouseholdMember; isHead: boolean }) {
    return (
        <View style={styles.memberCard}>
            <Ionicons name="person-circle-outline" size={52} color={Colors.tint_dark} />
            <View style={styles.memberInfo}>
                <Text style={styles.memberName}>{member.name || member.email}</Text>
                {!!member.phone && <Text style={styles.memberPhone}>{member.phone}</Text>}
            </View>
            <View style={[styles.roleBadge, isHead ? styles.roleBadgeHead : styles.roleBadgeMember]}>
                <Text style={[styles.roleText, isHead ? styles.roleTextHead : styles.roleTextMember]}>
                    {isHead ? 'Head' : 'Member'}
                </Text>
            </View>
        </View>
    );
}

// ─── main screen ─────────────────────────────────────────────────────────────

export default function HouseScreen() {
    const { focusedHousehold } = useHousehold();
    const [household,      setHousehold]      = useState<Household | null>(null);
    const [chores,         setChores]         = useState<Chore[]>([]);
    const [loading,        setLoading]        = useState(true);
    const [inviteCode,     setInviteCode]     = useState<string | null>(null);
    const [secondsLeft,    setSecondsLeft]    = useState(0);
    const [generatingCode, setGeneratingCode] = useState(false);
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

    // Chore modal state
    const [choreModal, setChoreModal] = useState<{
        visible:    boolean;
        name:       string;
        description: string;
        difficulty: number;
        editId:     number | null;  // null = create new
    }>({ visible: false, name: '', description: '', difficulty: 2, editId: null });
    const [savingChore,   setSavingChore]   = useState(false);
    const [deletingChore, setDeletingChore] = useState(false);
    const [alert, setAlert] = useState({ visible: false, title: '', message: '' });

    // ── load data ──
    useEffect(() => {
        const load = async () => {
            const token = await AsyncStorage.getItem('token');
            if (!token || !focusedHousehold) return;
            try {
                const [hh, ch] = await Promise.all([
                    householdApi.getHousehold(focusedHousehold.id, token),
                    choreApi.getHouseholdChores(focusedHousehold.id, token),
                ]);
                setHousehold(hh);
                setChores(ch);
            } finally {
                setLoading(false);
            }
        };
        load();
    }, [focusedHousehold]);

    useEffect(() => {
        return () => { if (timerRef.current) clearInterval(timerRef.current); };
    }, []);

    // ── invite code ──
    const handleGenerateCode = async () => {
        const token = await AsyncStorage.getItem('token');
        if (!token || !focusedHousehold) return;
        setGeneratingCode(true);
        try {
            const res = await householdApi.generateInviteCode(focusedHousehold.id, token);
            setInviteCode(res.code);
            const secs = Math.max(0, Math.floor(res.expires_at - Date.now() / 1000));
            setSecondsLeft(secs);
            if (timerRef.current) clearInterval(timerRef.current);
            timerRef.current = setInterval(() => {
                setSecondsLeft(prev => {
                    if (prev <= 1) { clearInterval(timerRef.current!); setInviteCode(null); return 0; }
                    return prev - 1;
                });
            }, 1000);
        } finally {
            setGeneratingCode(false);
        }
    };

    const formatTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

    // ── chore modal helpers ──
    const openAddChore = () =>
        setChoreModal({ visible: true, name: '', description: '', difficulty: 2, editId: null });

    const openEditChore = (chore: Chore) =>
        setChoreModal({ visible: true, name: chore.name, description: chore.description ?? '', difficulty: chore.difficulty, editId: chore.id });

    const handleSaveChore = async () => {
        if (!choreModal.name.trim()) {
            setAlert({ visible: true, title: 'Name Required', message: 'Please enter a chore name.' });
            return;
        }
        const token = await AsyncStorage.getItem('token');
        if (!token || !focusedHousehold) return;

        setSavingChore(true);
        try {
            if (choreModal.editId === null) {
                const created = await choreApi.createChore(
                    focusedHousehold.id, choreModal.name.trim(), choreModal.difficulty, token, choreModal.description.trim()
                );
                setChores(prev => [...prev, created]);
            } else {
                const updated = await choreApi.updateChore(
                    focusedHousehold.id, choreModal.editId, choreModal.name.trim(), choreModal.difficulty, token, choreModal.description.trim()
                );
                setChores(prev => prev.map(c => c.id === choreModal.editId ? updated : c));
            }
            setChoreModal(m => ({ ...m, visible: false }));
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
        } catch (err: any) {
            setAlert({ visible: true, title: 'Error', message: err.message });
        } finally {
            setDeletingChore(false);
        }
    };

    // ── render ──
    if (loading) {
        return (
            <View style={styles.centered}>
                <ActivityIndicator size="large" color={Colors.tint_dark} />
            </View>
        );
    }

    return (
        <>
            <ScrollView style={styles.screen} contentContainerStyle={styles.content}>

                {/* ── Members ── */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Members</Text>
                    {(household?.members ?? []).map(member => (
                        <MemberCard
                            key={member.id}
                            member={member}
                            isHead={member.id === household?.owner_user_id}
                        />
                    ))}

                    {inviteCode ? (
                        <View style={styles.codeBox}>
                            <Text style={styles.codeLabel}>Invite Code</Text>
                            <Text style={styles.codeText}>{inviteCode}</Text>
                            <Text style={styles.codeTimer}>Expires in {formatTime(secondsLeft)}</Text>
                        </View>
                    ) : (
                        <TouchableOpacity
                            style={styles.dashedButton}
                            onPress={handleGenerateCode}
                            activeOpacity={0.8}
                            disabled={generatingCode}
                        >
                            {generatingCode
                                ? <ActivityIndicator color={Colors.tint_dark} />
                                : <>
                                    <Ionicons name="person-add-outline" size={18} color={Colors.tint_dark} />
                                    <Text style={styles.dashedButtonText}>Add Member</Text>
                                </>
                            }
                        </TouchableOpacity>
                    )}
                </View>

                {/* ── Chores ── */}
                <View style={[styles.section, { marginTop: 12 }]}>
                    <Text style={styles.sectionTitle}>Chores</Text>

                    {chores.length === 0 ? (
                        <View style={styles.emptyState}>
                            <Ionicons name="list-outline" size={32} color={Colors.background_dark} />
                            <Text style={styles.emptyText}>No chores yet</Text>
                        </View>
                    ) : (
                        chores.map(chore => (
                            <View key={chore.id} style={styles.choreCard}>
                                <View style={styles.choreIconBg}>
                                    <Ionicons name="checkmark-circle-outline" size={22} color={Colors.background_light} />
                                </View>
                                <View style={styles.choreInfo}>
                                    <Text style={styles.choreName}>{chore.name}</Text>
                                    {!!chore.description && (
                                        <Text style={styles.choreDesc} numberOfLines={1}>{chore.description}</Text>
                                    )}
                                    <DifficultyDots value={chore.difficulty} />
                                </View>
                                <TouchableOpacity
                                    style={styles.choreEditBtn}
                                    onPress={() => openEditChore(chore)}
                                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                >
                                    <Ionicons name="pencil-outline" size={17} color={Colors.tint_dark} />
                                </TouchableOpacity>
                            </View>
                        ))
                    )}

                    <TouchableOpacity style={styles.dashedButton} onPress={openAddChore} activeOpacity={0.8}>
                        <Ionicons name="add-circle-outline" size={18} color={Colors.tint_dark} />
                        <Text style={styles.dashedButtonText}>Add Chore</Text>
                    </TouchableOpacity>
                </View>

            </ScrollView>

            {/* ── Chore modal ── */}
            <Modal
                visible={choreModal.visible}
                transparent
                animationType="fade"
                statusBarTranslucent
                onRequestClose={() => setChoreModal(m => ({ ...m, visible: false }))}
            >
                <TouchableOpacity
                    style={styles.modalOverlay}
                    activeOpacity={1}
                    onPress={() => setChoreModal(m => ({ ...m, visible: false }))}
                >
                    <TouchableOpacity style={styles.modalCard} activeOpacity={1}>
                        <Text style={styles.modalTitle}>
                            {choreModal.editId ? 'Edit Chore' : 'New Chore'}
                        </Text>

                        <Text style={styles.modalLabel}>Name</Text>
                        <TextInput
                            style={[AuthStyles.input, { marginBottom: 16 }]}
                            placeholder="Chore name..."
                            value={choreModal.name}
                            onChangeText={v => setChoreModal(m => ({ ...m, name: v }))}
                            autoFocus
                            maxLength={50}
                        />

                        <Text style={styles.modalLabel}>
                            Description <Text style={styles.modalLabelOptional}>(optional)</Text>
                        </Text>
                        <TextInput
                            style={[AuthStyles.input, styles.descInput, { marginBottom: 20 }]}
                            placeholder="Add a note..."
                            value={choreModal.description}
                            onChangeText={v => setChoreModal(m => ({ ...m, description: v }))}
                            multiline
                            numberOfLines={2}
                            maxLength={200}
                        />

                        <Text style={styles.modalLabel}>Difficulty</Text>
                        <View style={styles.diffRow}>
                            {[1, 2, 3, 4, 5].map(d => (
                                <TouchableOpacity
                                    key={d}
                                    onPress={() => setChoreModal(m => ({ ...m, difficulty: d }))}
                                    style={{ padding: 2 }}
                                >
                                    <Ionicons
                                        name={d <= choreModal.difficulty ? 'star' : 'star-outline'}
                                        size={30}
                                        color={Colors.tint_dark}
                                    />
                                </TouchableOpacity>
                            ))}
                        </View>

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
        </>
    );
}

// ─── styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
    screen: {
        flex: 1,
        backgroundColor: Colors.background_light,
    },
    content: {
        padding: 16,
        paddingBottom: 32,
    },
    centered: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: Colors.background,
    },
    section: {
        backgroundColor: Colors.background,
        borderRadius: 16,
        padding: 12,
        gap: 10,
    },
    sectionTitle: {
        fontFamily: Fonts.sifonn,
        fontSize: 16,
        color: Colors.text,
        marginBottom: 4,
        marginLeft: 4,
    },
    // Members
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
    memberPhone: { fontSize: 13, color: Colors.tabIconDefault, marginTop: 2 },
    roleBadge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 8 },
    roleBadgeHead: { backgroundColor: Colors.tint_dark },
    roleBadgeMember: { backgroundColor: Colors.background_dark, borderWidth: 1, borderColor: Colors.tabIconDefault },
    roleText: { fontSize: 13, fontWeight: '600' },
    roleTextHead: { color: Colors.background_light },
    roleTextMember: { color: Colors.tabIconDefault },
    // Shared dashed button
    dashedButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: Colors.background_light,
        borderRadius: 12,
        padding: 14,
        borderWidth: 1.5,
        borderColor: Colors.tint_dark,
        borderStyle: 'dashed',
    },
    dashedButtonText: { fontSize: 15, fontWeight: '600', color: Colors.tint_dark },
    // Invite code
    codeBox: {
        alignItems: 'center',
        backgroundColor: Colors.background_light,
        borderRadius: 12,
        padding: 16,
        gap: 6,
        borderWidth: 1.5,
        borderColor: Colors.tint_dark,
    },
    codeLabel: { fontSize: 12, color: Colors.tabIconDefault, textTransform: 'uppercase', letterSpacing: 1 },
    codeText: { fontFamily: Fonts.sifonn, fontSize: 32, color: Colors.tint_dark, letterSpacing: 6 },
    codeTimer: { fontSize: 13, color: Colors.tabIconDefault },
    // Chore cards
    choreCard: {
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
    choreEditBtn: { padding: 6 },
    emptyState: {
        alignItems: 'center',
        paddingVertical: 24,
        gap: 8,
    },
    emptyText: { fontSize: 14, color: Colors.tabIconDefault },
    // Modal
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        padding: 28,
    },
    modalCard: {
        backgroundColor: Colors.background_light,
        borderRadius: 20,
        padding: 24,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 12,
        elevation: 8,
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
    diffRow: { flexDirection: 'row', gap: 6 },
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
});
