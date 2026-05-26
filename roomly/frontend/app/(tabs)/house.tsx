import React, { useEffect, useRef, useState } from 'react';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import {
    View, Text, ScrollView, StyleSheet, ActivityIndicator,
    TouchableOpacity, AppState,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { Colors, Fonts } from '../../src/constants/theme';
import { householdApi, Household, HouseholdMember } from '../../src/api/household';
import { useHousehold } from '../../src/context/HouseholdContext';
import AlertModal from '../../src/components/AlertModal';

// ─── sub-components ──────────────────────────────────────────────────────────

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
    const tabBarHeight = useBottomTabBarHeight();
    const router = useRouter();
    const { focusedHousehold } = useHousehold();
    const [household, setHousehold] = useState<Household | null>(null);
    const [loading, setLoading] = useState(true);
    const [inviteCode, setInviteCode] = useState<string | null>(null);
    const [secondsLeft, setSecondsLeft] = useState(0);
    const [generatingCode, setGeneratingCode] = useState(false);
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const expiresAtRef = useRef<number>(0); // absolute unix timestamp (seconds)
    const [alert, setAlert] = useState({ visible: false, title: '', message: '' });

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
                const hh = await householdApi.getHousehold(focusedHousehold.id, token);
                setHousehold(hh);
            } finally {
                setLoading(false);
            }
        };
        load();
    }, [focusedHousehold]);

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
                    <Text style={styles.householdName}>{household?.name ?? '—'}</Text>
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
