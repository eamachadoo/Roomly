import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import {
    View, Text, StyleSheet, ActivityIndicator,
    TouchableOpacity, AppState,
} from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter, useFocusEffect } from 'expo-router';
import { Colors, Fonts } from '../../src/constants/theme';
import { householdApi, Household, HouseholdMember } from '../../src/api/household';
import { choreApi, FairnessReport } from '../../src/api/chore';
import { useHousehold } from '../../src/context/HouseholdContext';
import AlertModal from '../../src/components/AlertModal';

// ─── sub-components ──────────────────────────────────────────────────────────

const AVATAR_COLORS = ['#3ec7b9', '#008080', '#d2b48c', '#83d593', '#5a4343', '#7c9408'];
function avatarColor(id: number) { return AVATAR_COLORS[id % AVATAR_COLORS.length]; }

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

function fairLabel(ratio: number, completedCount: number): { text: string; color: string; bg: string } {
    if (completedCount === 0) return { text: 'No tasks yet', color: Colors.tabIconDefault, bg: Colors.background_dark };
    if (ratio >= 1.3) return { text: 'Star performer', color: Colors.success,   bg: '#eaf7ee' };
    if (ratio >= 1.1) return { text: 'Doing great',    color: Colors.success,   bg: '#eaf7ee' };
    if (ratio >= 0.9) return { text: 'On track',       color: Colors.tint_dark, bg: Colors.background_light };
    if (ratio >= 0.7) return { text: 'Could do more',  color: '#b86e1a',        bg: '#fdf0e0' };
    return              { text: 'Needs to step up', color: Colors.error,     bg: '#fdeaea' };
}

function FairnessRow({ name, userId, ratio, completedCount, isTop }: {
    name: string; userId: number; ratio: number; completedCount: number; isTop: boolean;
}) {
    const initial = (name || '?')[0]?.toUpperCase() ?? '?';
    const label = fairLabel(ratio, completedCount);
    const showCrown = isTop && completedCount > 0;
    return (
        <View style={styles.fairRow}>
            <View style={styles.fairAvatarWrap}>
                <View style={[styles.fairAvatar, { backgroundColor: avatarColor(userId) }]}>
                    <Text style={styles.fairAvatarText}>{initial}</Text>
                </View>
                {showCrown && (
                    <View style={styles.fairCrown}>
                        <Ionicons name="ribbon" size={10} color="#fff" />
                    </View>
                )}
            </View>
            <View style={styles.fairBody}>
                <Text style={styles.fairName} numberOfLines={1}>{name || `User #${userId}`}</Text>
                <Text style={styles.fairSub}>
                    {completedCount === 0 ? 'Nothing done yet' : `${completedCount} task${completedCount === 1 ? '' : 's'} done`}
                </Text>
            </View>
            <View style={[styles.fairBadge, { backgroundColor: label.bg }]}>
                <Text style={[styles.fairBadgeText, { color: label.color }]}>{label.text}</Text>
            </View>
        </View>
    );
}

// ─── main screen ─────────────────────────────────────────────────────────────

export default function HouseScreen() {
    const tabBarHeight = useBottomTabBarHeight();
    const router = useRouter();
    const { focusedHousehold } = useHousehold();
    const [household, setHousehold] = useState<Household | null>(null);
    const [currentUserId, setCurrentUserId] = useState<number | null>(null);
    const [loading, setLoading] = useState(true);
    const [inviteCode, setInviteCode] = useState<string | null>(null);
    const [secondsLeft, setSecondsLeft] = useState(0);
    const [generatingCode, setGeneratingCode] = useState(false);
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const expiresAtRef = useRef<number>(0); // absolute unix timestamp (seconds)
    const [alert, setAlert] = useState({ visible: false, title: '', message: '' });
    const [fairness, setFairness] = useState<FairnessReport | null>(null);
    const [fairnessLoading, setFairnessLoading] = useState(true);

    const syncTimer = () => {
        const remaining = Math.max(0, Math.floor(expiresAtRef.current - Date.now() / 1000));
        setSecondsLeft(remaining);
        if (remaining <= 0) {
            if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
            setInviteCode(null);
        }
    };

    // ── load data ──
    useEffect(() => {
        const load = async () => {
            const token = await AsyncStorage.getItem('token');
            if (!token || !focusedHousehold) return;
            try {
                const [hh, userRaw] = await Promise.all([
                    householdApi.getHousehold(focusedHousehold.id, token),
                    AsyncStorage.getItem('user'),
                ]);
                setHousehold(hh);
                if (userRaw) setCurrentUserId(JSON.parse(userRaw).id ?? null);
            } finally {
                setLoading(false);
            }
        };
        load();
    }, [focusedHousehold]);

    useFocusEffect(useCallback(() => {
        const loadFairness = async () => {
            const token = await AsyncStorage.getItem('token');
            if (!token || !focusedHousehold) { setFairnessLoading(false); return; }
            setFairnessLoading(true);
            try {
                const report = await choreApi.getFairnessScores(focusedHousehold.id, token);
                setFairness(report);
            } catch {
                setFairness(null);
            } finally {
                setFairnessLoading(false);
            }
        };
        loadFairness();
        return () => {
            setInviteCode(null);
            if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
            expiresAtRef.current = 0;
        };
    }, [focusedHousehold]));

    useEffect(() => {
        const sub = AppState.addEventListener('change', state => {
            if (state === 'active' && expiresAtRef.current > 0) syncTimer();
        });
        return () => {
            sub.remove();
            if (timerRef.current) clearInterval(timerRef.current);
        };
    }, []);

    // ── invite code ──
    const handleGenerateCode = async () => {
        const token = await AsyncStorage.getItem('token');
        if (!token || !focusedHousehold) return;
        setGeneratingCode(true);
        try {
            const res = await householdApi.generateInviteCode(focusedHousehold.id, token);
            expiresAtRef.current = res.expires_at;
            setInviteCode(res.code);
            syncTimer();
            if (timerRef.current) clearInterval(timerRef.current);
            timerRef.current = setInterval(syncTimer, 1000);
        } finally {
            setGeneratingCode(false);
        }
    };

    const formatTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

    // ── render ──
    if (loading) {
        return (
            <View style={styles.centered}>
                <ActivityIndicator size="large" color={Colors.tint_dark} />
            </View>
        );
    }

    const sinceLabel = (() => {
        if (!household?.created_at) return null;
        const d = new Date(household.created_at);
        return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    })();

    return (
        <>
            <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingBottom: tabBarHeight + 16 }]}>

                {/* ── Household header ── */}
                <View style={styles.householdHeader}>
                    <Text style={styles.householdName}>{focusedHousehold?.name ?? household?.name ?? '—'}</Text>
                    <Text style={styles.householdSince}>
                        Managing harmony since {sinceLabel ?? '—'}
                    </Text>
                    <View style={styles.locationRow}>
                        <Ionicons name="location-outline" size={14} color={Colors.tabIconDefault} />
                        <Text style={styles.locationText}>
                            {household?.location ?? 'Location not set'}
                        </Text>
                    </View>
                </View>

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
                        <TouchableOpacity
                            style={styles.codeBox}
                            onPress={() => Clipboard.setStringAsync(inviteCode)}
                            activeOpacity={0.7}
                        >
                            <Text style={styles.codeLabel}>Invite Code · Tap to copy</Text>
                            <Text style={styles.codeText}>{inviteCode}</Text>
                            <Text style={styles.codeTimer}>Expires in {formatTime(secondsLeft)}</Text>
                        </TouchableOpacity>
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

                {/* ── Fairness ── */}
                <View style={[styles.section, { marginTop: 12 }]}>
                    <View style={styles.fairHeader}>
                        <Text style={styles.sectionTitle}>Contributions</Text>
                        {!fairnessLoading && fairness && (
                            <Text style={styles.fairPeriod}>last {fairness.days} days</Text>
                        )}
                    </View>

                    {fairnessLoading ? (
                        <ActivityIndicator color={Colors.tint_dark} style={{ marginVertical: 16 }} />
                    ) : !fairness || fairness.scores.length === 0 ? (
                        <View style={styles.fairEmpty}>
                            <Ionicons name="stats-chart-outline" size={28} color={Colors.background_dark} />
                            <Text style={styles.fairEmptyText}>No data yet</Text>
                        </View>
                    ) : fairness.total_duration === 0 ? (
                        <View style={styles.fairEmpty}>
                            <Ionicons name="stats-chart-outline" size={28} color={Colors.background_dark} />
                            <Text style={styles.fairEmptyText}>No tasks completed in this period</Text>
                        </View>
                    ) : (() => {
                        const sorted = [...fairness.scores].sort((a, b) => b.ratio - a.ratio);
                        return (
                            <View style={styles.fairList}>
                                {sorted.map((s, i) => (
                                    <FairnessRow
                                        key={s.user_id}
                                        name={s.name}
                                        userId={s.user_id}
                                        ratio={s.ratio}
                                        completedCount={s.completed_count}
                                        isTop={i === 0}
                                    />
                                ))}
                            </View>
                        );
                    })()}
                </View>

                {/* ── Chores ── */}
                <TouchableOpacity
                    style={[styles.section, styles.navRow, { marginTop: 12 }]}
                    onPress={() => router.push('/manage-chores')}
                    activeOpacity={0.8}
                >
                    <View style={styles.navRowLeft}>
                        <View style={styles.navIconBg}>
                            <Ionicons name="checkmark-done-outline" size={20} color={Colors.background_light} />
                        </View>
                        <Text style={styles.navRowLabel}>Chores</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color={Colors.tabIconDefault} />
                </TouchableOpacity>

                {/* ── Household Settings (owner only) ── */}
                {currentUserId === household?.owner_user_id && (
                    <TouchableOpacity
                        style={[styles.section, styles.navRow, { marginTop: 12 }]}
                        onPress={() => router.push('/household-settings')}
                        activeOpacity={0.8}
                    >
                        <View style={styles.navRowLeft}>
                            <View style={[styles.navIconBg, { backgroundColor: Colors.text }]}>
                                <Ionicons name="settings-outline" size={20} color={Colors.background_light} />
                            </View>
                            <Text style={styles.navRowLabel}>Household Settings</Text>
                        </View>
                        <Ionicons name="chevron-forward" size={20} color={Colors.tabIconDefault} />
                    </TouchableOpacity>
                )}

            </ScrollView>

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
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.06,
        shadowRadius: 4,
        elevation: 2,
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
    // Dashed button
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
    // Household header
    householdHeader: {
        paddingHorizontal: 4,
        paddingVertical: 12,
        gap: 4,
    },
    householdName: {
        fontFamily: Fonts.sifonn,
        fontSize: 26,
        color: Colors.text,
    },
    householdSince: {
        fontSize: 13,
        color: Colors.tabIconDefault,
        marginTop: 2,
    },
    locationRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        marginTop: 4,
    },
    locationText: {
        fontSize: 13,
        color: Colors.tabIconDefault,
    },
    // Fairness
    fairHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    fairPeriod: {
        fontSize: 12,
        fontWeight: '600',
        color: Colors.tabIconDefault,
    },
    fairList: {
        gap: 10,
    },
    fairEmpty: {
        alignItems: 'center',
        paddingVertical: 16,
        gap: 8,
    },
    fairEmptyText: {
        fontSize: 13,
        color: Colors.tabIconDefault,
        textAlign: 'center',
    },
    fairRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: Colors.background_light,
        borderRadius: 12,
        padding: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.06,
        shadowRadius: 3,
        elevation: 2,
    },
    fairAvatarWrap: {
        position: 'relative' as any,
        flexShrink: 0,
    },
    fairAvatar: {
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: 'center',
        justifyContent: 'center',
    },
    fairAvatarText: {
        fontSize: 15,
        fontWeight: '700',
        color: '#fff',
    },
    fairCrown: {
        position: 'absolute' as any,
        top: -3,
        right: -3,
        width: 16,
        height: 16,
        borderRadius: 8,
        backgroundColor: Colors.success,
        alignItems: 'center',
        justifyContent: 'center',
    },
    fairBody: {
        flex: 1,
        gap: 2,
    },
    fairName: {
        fontSize: 14,
        fontWeight: '600',
        color: Colors.text,
    },
    fairSub: {
        fontSize: 12,
        color: Colors.tabIconDefault,
    },
    fairBadge: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 20,
    },
    fairBadgeText: {
        fontSize: 12,
        fontWeight: '700',
    },
    // Navigation row (chores card)
    navRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 14,
    },
    navRowLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    navIconBg: {
        width: 36,
        height: 36,
        borderRadius: 9,
        backgroundColor: Colors.tint_dark,
        alignItems: 'center',
        justifyContent: 'center',
    },
    navRowLabel: {
        fontSize: 15,
        fontWeight: '600',
        color: Colors.text,
    },
});
