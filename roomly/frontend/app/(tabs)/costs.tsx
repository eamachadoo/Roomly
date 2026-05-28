import React, { useCallback, useState } from 'react';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { View, Text, ScrollView, StyleSheet, ActivityIndicator, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Colors, Fonts } from '../../src/constants/theme';
import { financeApi, Debt } from '../../src/api/finance';
import { householdApi, HouseholdMember } from '../../src/api/household';
import { api } from '../../src/api/auth';
import { useHousehold } from '../../src/context/HouseholdContext';
import AlertModal from '../../src/components/AlertModal';

// ── stubs ─────────────────────────────────────────────────────────────────────

const STUB_RENT = {
    total: 1200,
    yourShare: 400,
    dueDay: 1,
    isPaid: false,
    members: 3,
};

const AVATAR_COLORS = ['#3ec7b9', '#008080', '#d2b48c', '#83d593', '#5a4343', '#7c9408'];
function avatarColor(id: number) { return AVATAR_COLORS[id % AVATAR_COLORS.length]; }

// ─── main screen ─────────────────────────────────────────────────────────────

export default function CostsScreen() {
    const tabBarHeight = useBottomTabBarHeight();
    const { focusedHousehold } = useHousehold();

    const [loading, setLoading] = useState(true);
    const [myBalance, setMyBalance] = useState(0);
    const [debts, setDebts] = useState<Debt[]>([]);
    const [members, setMembers] = useState<HouseholdMember[]>([]);
    const [settleTarget, setSettleTarget] = useState<Debt | null>(null);
    const [settling, setSettling] = useState<number | null>(null);
    const [errorAlert, setErrorAlert] = useState<{ visible: boolean; title: string; message: string }>({ visible: false, title: '', message: '' });

    const load = useCallback(async () => {
        const token = await AsyncStorage.getItem('token');
        if (!token || !focusedHousehold) { setLoading(false); return; }
        try {
            const [me, balances, debtList, hh] = await Promise.all([
                api.verifyToken(token),
                financeApi.getBalance(focusedHousehold.id, token),
                financeApi.getDebts(focusedHousehold.id, token),
                householdApi.getHousehold(focusedHousehold.id, token),
            ]);
            const myBal = balances.find(b => b.user_id === me.user_id);
            setMyBalance(myBal?.amount ?? 0);
            setDebts(debtList);
            setMembers(hh.members);
        } finally {
            setLoading(false);
        }
    }, [focusedHousehold]);

    useFocusEffect(useCallback(() => { load(); }, [load]));

    const handleSettle = useCallback(async (debt: Debt) => {
        const token = await AsyncStorage.getItem('token');
        if (!token || !focusedHousehold) return;
        setSettling(debt.to_user_id);
        try {
            await financeApi.settleDebt(focusedHousehold.id, debt.to_user_id, debt.amount, token);
            await load();
        } catch (e: any) {
            setErrorAlert({ visible: true, title: 'Could not settle debt', message: e?.message || 'Please try again.' });
        } finally {
            setSettling(null);
        }
    }, [focusedHousehold, load]);

    const memberById = (id: number) => members.find(m => m.id === id);
    const dueLabel = `${STUB_RENT.dueDay}${ordinal(STUB_RENT.dueDay)} of each month`;

    const isOwed = myBalance > 0.01;
    const owes = myBalance < -0.01;

    return (
        <View style={styles.screen}>

            {/* ── Always-visible top: header + balance ── */}
            <View style={styles.topFixed}>
                <View style={styles.header}>
                    <Text style={styles.headerTitle}>Costs</Text>
                    <Text style={styles.headerSub}>Track rent and shared expenses</Text>
                </View>

                <View style={styles.card}>
                    <View style={styles.cardTop}>
                        <View style={styles.cardIconWrap}>
                            <Ionicons name="bar-chart-outline" size={18} color={Colors.tint_dark} />
                        </View>
                        <Text style={styles.cardTitle}>Expenses</Text>
                        {loading && (
                            <ActivityIndicator size="small" color={Colors.tint_dark} style={styles.loader} />
                        )}
                    </View>

                    <View style={styles.divider} />

                    <View style={styles.balanceRow}>
                        <View style={styles.balanceLeft}>
                            <Text style={styles.balanceLabel}>YOUR BALANCE</Text>
                            <Text style={[
                                styles.balanceAmount,
                                isOwed && styles.amountPositive,
                                owes && styles.amountNegative,
                            ]}>
                                {isOwed ? '+' : owes ? '-' : ''}€{Math.abs(myBalance).toFixed(2)}
                            </Text>
                        </View>
                        <View style={[
                            styles.statusBadge,
                            isOwed && styles.statusBadgePositive,
                            owes && styles.statusBadgeNegative,
                        ]}>
                            <Text style={[
                                styles.statusText,
                                isOwed && styles.statusTextPositive,
                                owes && styles.statusTextNegative,
                            ]}>
                                {isOwed ? 'Owed to you' : owes ? 'You owe' : 'Settled'}
                            </Text>
                        </View>
                    </View>
                </View>
            </View>

            {/* ── Scrollable content ── */}
            <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, { paddingBottom: tabBarHeight + 16 }]}>

                {/* Debts card */}
                <View style={styles.card}>
                    {!loading && debts.length > 0 && (
                        <>
                            <Text style={styles.sectionLabel}>WHAT YOU OWE</Text>
                            {debts.map((debt, i) => {
                                const member = memberById(debt.to_user_id);
                                const name = member?.name || member?.email || `User #${debt.to_user_id}`;
                                const isSettling = settling === debt.to_user_id;
                                return (
                                    <View key={i} style={styles.debtRow}>
                                        <View style={[
                                            styles.debtAvatar,
                                            { backgroundColor: avatarColor(debt.to_user_id) },
                                        ]}>
                                            <Text style={styles.debtAvatarText}>{name[0].toUpperCase()}</Text>
                                        </View>
                                        <View style={styles.debtMiddle}>
                                            <Text style={styles.debtName}>{name}</Text>
                                            <Text style={styles.debtAmount}>€{debt.amount.toFixed(2)}</Text>
                                        </View>
                                        <TouchableOpacity
                                            style={[styles.settleBtn, isSettling && styles.settleBtnDisabled]}
                                            onPress={() => setSettleTarget(debt)}
                                            disabled={isSettling}
                                        >
                                            {isSettling ? (
                                                <ActivityIndicator size="small" color="#fff" />
                                            ) : (
                                                <>
                                                    <Ionicons name="checkmark-circle" size={14} color="#fff" />
                                                    <Text style={styles.settleBtnText}>Mark paid</Text>
                                                </>
                                            )}
                                        </TouchableOpacity>
                                    </View>
                                );
                            })}
                        </>
                    )}

                    {!loading && !owes && debts.length === 0 && (
                        <View style={styles.emptyRow}>
                            <Ionicons name="checkmark-circle-outline" size={20} color={Colors.success} />
                            <Text style={styles.emptyText}>No outstanding debts</Text>
                        </View>
                    )}

                    {loading && <View style={styles.emptyRow} />}
                </View>

                {/* ── Rent card ── */}
                <View style={styles.card}>
                    <View style={styles.rentTop}>
                        <View style={styles.cardIconWrap}>
                            <Ionicons name="home" size={18} color={Colors.tint_dark} />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.rentLabel}>Monthly Rent</Text>
                            <Text style={styles.rentTotal}>€{STUB_RENT.total.toLocaleString()}</Text>
                        </View>
                        <View style={[styles.statusBadge, STUB_RENT.isPaid && styles.statusBadgePositive]}>
                            <Text style={[styles.statusText, STUB_RENT.isPaid && styles.statusTextPositive]}>
                                {STUB_RENT.isPaid ? 'Paid' : 'Unpaid'}
                            </Text>
                        </View>
                    </View>

                    <View style={styles.divider} />

                    <View style={styles.infoRow}>
                        <View style={styles.infoLeft}>
                            <Ionicons name="person-outline" size={15} color={Colors.tabIconDefault} />
                            <Text style={styles.infoLabel}>Your share</Text>
                        </View>
                        <Text style={styles.infoValue}>€{STUB_RENT.yourShare.toLocaleString()}</Text>
                    </View>

                    <View style={styles.infoRow}>
                        <View style={styles.infoLeft}>
                            <Ionicons name="people-outline" size={15} color={Colors.tabIconDefault} />
                            <Text style={styles.infoLabel}>Split between</Text>
                        </View>
                        <Text style={styles.infoValue}>{STUB_RENT.members} people</Text>
                    </View>

                    <View style={styles.infoRow}>
                        <View style={styles.infoLeft}>
                            <Ionicons name="calendar-outline" size={15} color={Colors.tabIconDefault} />
                            <Text style={styles.infoLabel}>Due date</Text>
                        </View>
                        <Text style={styles.infoValue}>{dueLabel}</Text>
                    </View>
                </View>

            </ScrollView>

            <AlertModal
                visible={settleTarget !== null}
                title="Mark debt as paid?"
                message={
                    settleTarget
                        ? `Confirm you paid €${settleTarget.amount.toFixed(2)} to ${
                              memberById(settleTarget.to_user_id)?.name
                              || memberById(settleTarget.to_user_id)?.email
                              || `User #${settleTarget.to_user_id}`
                          }. They will be notified.`
                        : ''
                }
                confirmLabel="Mark paid"
                onClose={() => setSettleTarget(null)}
                onConfirm={() => {
                    if (settleTarget) handleSettle(settleTarget);
                }}
            />

            <AlertModal
                visible={errorAlert.visible}
                title={errorAlert.title}
                message={errorAlert.message}
                onClose={() => setErrorAlert({ visible: false, title: '', message: '' })}
            />
        </View>
    );
}

function ordinal(n: number): string {
    if (n >= 11 && n <= 13) return 'th';
    switch (n % 10) {
        case 1: return 'st';
        case 2: return 'nd';
        case 3: return 'rd';
        default: return 'th';
    }
}

// ─── styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
    screen: {
        flex: 1,
        backgroundColor: Colors.background_light,
    },
    topFixed: {
        backgroundColor: Colors.background_light,
        paddingHorizontal: 16,
        paddingTop: 16,
        paddingBottom: 12,
        gap: 12,
    },
    scroll: {
        flex: 1,
    },
    content: {
        paddingHorizontal: 16,
        paddingBottom: 32,
        gap: 12,
    },
    // Header
    header: {
        paddingHorizontal: 4,
        paddingVertical: 4,
        gap: 4,
    },
    headerTitle: {
        fontFamily: Fonts.sifonn,
        fontSize: 26,
        color: Colors.text,
    },
    headerSub: {
        fontSize: 13,
        color: Colors.tabIconDefault,
        marginTop: 2,
    },
    // Shared card
    card: {
        backgroundColor: Colors.background,
        borderRadius: 16,
        padding: 16,
        gap: 12,
    },
    cardTop: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    cardIconWrap: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: Colors.background_light,
        alignItems: 'center',
        justifyContent: 'center',
    },
    cardTitle: {
        fontFamily: Fonts.sifonn,
        fontSize: 16,
        color: Colors.text,
        flex: 1,
    },
    loader: {
        marginLeft: 'auto' as any,
    },
    divider: {
        height: 1,
        backgroundColor: Colors.background_dark,
    },
    // Shared status badge
    statusBadge: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 20,
        backgroundColor: Colors.background_dark,
        alignSelf: 'flex-start',
    },
    statusBadgePositive: {
        backgroundColor: '#d0f0da',
    },
    statusBadgeNegative: {
        backgroundColor: '#f5d0d0',
    },
    statusText: {
        fontSize: 12,
        fontWeight: '700',
        color: Colors.tabIconDefault,
    },
    statusTextPositive: {
        color: Colors.success,
    },
    statusTextNegative: {
        color: Colors.error,
    },
    // Expenses – balance
    balanceRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    balanceLeft: {
        gap: 2,
    },
    balanceLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: Colors.tabIconDefault,
        textTransform: 'uppercase',
        letterSpacing: 0.8,
    },
    balanceAmount: {
        fontFamily: Fonts.sifonn,
        fontSize: 22,
        color: Colors.text,
    },
    amountPositive: {
        color: Colors.success,
    },
    amountNegative: {
        color: Colors.error,
    },
    // Expenses – debts
    sectionLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: Colors.tabIconDefault,
        textTransform: 'uppercase',
        letterSpacing: 0.8,
        marginBottom: -4,
    },
    debtRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    debtAvatar: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    debtAvatarText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#fff',
    },
    debtMiddle: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    debtName: {
        fontSize: 14,
        fontWeight: '500',
        color: Colors.text,
        flexShrink: 1,
    },
    debtAmount: {
        fontSize: 14,
        fontWeight: '700',
        color: Colors.error,
    },
    settleBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: Colors.success,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 14,
        minWidth: 86,
        justifyContent: 'center',
    },
    settleBtnDisabled: {
        opacity: 0.6,
    },
    settleBtnText: {
        color: '#fff',
        fontSize: 12,
        fontWeight: '700',
    },
    // Empty state
    emptyRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    emptyText: {
        fontSize: 14,
        color: Colors.tabIconDefault,
        fontWeight: '500',
    },
    // Rent card
    rentTop: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    rentLabel: {
        fontSize: 11,
        fontWeight: '600',
        color: Colors.tabIconDefault,
        textTransform: 'uppercase',
        letterSpacing: 0.6,
    },
    rentTotal: {
        fontFamily: Fonts.sifonn,
        fontSize: 22,
        color: Colors.text,
        marginTop: 2,
    },
    infoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    infoLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    infoLabel: {
        fontSize: 14,
        color: Colors.tabIconDefault,
        fontWeight: '500',
    },
    infoValue: {
        fontSize: 14,
        fontWeight: '700',
        color: Colors.text,
    },
});
