import React, { useCallback, useEffect, useState } from 'react';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { View, Text, StyleSheet, ActivityIndicator, TouchableOpacity } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Colors, Fonts } from '../../src/constants/theme';
import {
    ExpenseDetail,
    financeApi,
    PairBalance,
    PairExpenseDetail,
    RentStatus,
} from '../../src/api/finance';
import { householdApi, HouseholdMember } from '../../src/api/household';
import { api } from '../../src/api/auth';
import { useHousehold } from '../../src/context/HouseholdContext';
import AlertModal from '../../src/components/AlertModal';
import { AddExpenseModal, RentAmountModal } from '../../src/components/CostsModals';

const AVATAR_COLORS = ['#3ec7b9', '#008080', '#d2b48c', '#83d593', '#5a4343', '#7c9408'];
function avatarColor(id: number) { return AVATAR_COLORS[id % AVATAR_COLORS.length]; }

const COOLDOWN_MS = 60 * 60 * 1000; // 1 hour
const COOLDOWNS_KEY = 'remind_cooldowns';

// ─── main screen ─────────────────────────────────────────────────────────────

export default function CostsScreen() {
    const tabBarHeight = useBottomTabBarHeight();
    const { focusedHousehold } = useHousehold();

    const [loading, setLoading] = useState(true);
    const [myBalance, setMyBalance] = useState(0);
    const [myUserId, setMyUserId] = useState<number | null>(null);
    const [ownerUserId, setOwnerUserId] = useState<number | null>(null);
    const [pairBalances, setPairBalances] = useState<PairBalance[]>([]);
    const [expenses, setExpenses] = useState<ExpenseDetail[]>([]);
    const [rent, setRent] = useState<RentStatus | null>(null);
    const [members, setMembers] = useState<HouseholdMember[]>([]);
    const [expenseModalOpen, setExpenseModalOpen] = useState(false);
    const [rentModalOpen, setRentModalOpen] = useState(false);
    const [addingExpense, setAddingExpense] = useState(false);
    const [payingExpenseId, setPayingExpenseId] = useState<number | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<ExpenseDetail | null>(null);
    const [deletingExpense, setDeletingExpense] = useState(false);
    const [savingRent, setSavingRent] = useState(false);
    const [payingRent, setPayingRent] = useState(false);
    const [settleTarget, setSettleTarget] = useState<PairBalance | null>(null);
    const [settling, setSettling] = useState<number | null>(null);
    const [reminding, setReminding] = useState<number | null>(null);
    const [cooldowns, setCooldowns] = useState<Record<string, number>>({});
    const [, setTick] = useState(0);
    const [expandedUserId, setExpandedUserId] = useState<number | null>(null);
    const [breakdowns, setBreakdowns] = useState<Record<number, PairExpenseDetail[]>>({});
    const [loadingBreakdown, setLoadingBreakdown] = useState<number | null>(null);
    const [expandedExpenses, setExpandedExpenses] = useState<Set<number>>(new Set());
    const [errorAlert, setErrorAlert] = useState<{ visible: boolean; title: string; message: string }>({ visible: false, title: '', message: '' });

    // Tick every 30 s so countdown labels stay current without hammering renders.
    useEffect(() => {
        const t = setInterval(() => setTick(n => n + 1), 30_000);
        return () => clearInterval(t);
    }, []);

    // Load persisted cooldowns once on mount and prune expired entries.
    useEffect(() => {
        AsyncStorage.getItem(COOLDOWNS_KEY).then(raw => {
            if (!raw) return;
            const all: Record<string, number> = JSON.parse(raw);
            const now = Date.now();
            const pruned = Object.fromEntries(
                Object.entries(all).filter(([, t]) => now - t < COOLDOWN_MS)
            );
            setCooldowns(pruned);
            if (Object.keys(pruned).length !== Object.keys(all).length) {
                AsyncStorage.setItem(COOLDOWNS_KEY, JSON.stringify(pruned));
            }
        });
    }, []);

    const cdKey = (userId: number) => `${focusedHousehold?.id}_${userId}`;
    const cooldownRemaining = (userId: number) => {
        const sentAt = cooldowns[cdKey(userId)];
        if (!sentAt) return 0;
        return Math.max(0, sentAt + COOLDOWN_MS - Date.now());
    };
    const cooldownLabel = (ms: number) => {
        const mins = Math.ceil(ms / 60_000);
        return mins >= 60 ? `${Math.ceil(mins / 60)}h` : `${mins}m`;
    };

    const toggleExpense = (id: number) =>
        setExpandedExpenses(prev => {
            const next = new Set(prev);
            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }
            return next;
        });

    const shoppingItems = (desc: string): string[] => {
        if (!desc.startsWith('Shopping:')) return [];
        return desc.slice('Shopping:'.length).split(',').map(s => s.trim()).filter(Boolean);
    };

    const load = useCallback(async () => {
        const token = await AsyncStorage.getItem('token');
        if (!token || !focusedHousehold) { setLoading(false); return; }
        try {
            const [me, balances, pairs, expenseItems, rentStatus, hh] = await Promise.all([
                api.verifyToken(token),
                financeApi.getBalance(focusedHousehold.id, token),
                financeApi.getPairwiseBalances(focusedHousehold.id, token),
                financeApi.getExpenses(focusedHousehold.id, token),
                financeApi.getRentStatus(focusedHousehold.id, token),
                householdApi.getHousehold(focusedHousehold.id, token),
            ]);
            const myBal = balances.find(b => b.user_id === me.user_id);
            setMyUserId(me.user_id);
            setMyBalance(myBal?.amount ?? 0);
            setPairBalances(pairs);
            setExpenses(expenseItems);
            setRent(rentStatus);
            setMembers(hh.members);
            setOwnerUserId(hh.owner_user_id);
        } finally {
            setLoading(false);
        }
    }, [focusedHousehold]);

    useFocusEffect(useCallback(() => { load(); }, [load]));

    const handleSettle = useCallback(async (pair: PairBalance) => {
        const token = await AsyncStorage.getItem('token');
        if (!token || !focusedHousehold) return;
        setSettling(pair.other_user_id);
        try {
            await financeApi.settleDebt(focusedHousehold.id, pair.other_user_id, Math.abs(pair.amount), token);
            setBreakdowns({});
            await load();
        } catch (e: any) {
            setErrorAlert({ visible: true, title: 'Could not settle debt', message: e?.message || 'Please try again.' });
        } finally {
            setSettling(null);
        }
    }, [focusedHousehold, load]);

    const handleAddExpense = useCallback(async (
        description: string,
        amount: number,
        userIds: number[],
    ) => {
        const token = await AsyncStorage.getItem('token');
        if (!token || !focusedHousehold || myUserId === null) return;
        setAddingExpense(true);
        try {
            await financeApi.logExpense(
                focusedHousehold.id,
                myUserId,
                Math.round(amount * 100) / 100,
                description,
                userIds,
                token,
            );
            setExpenseModalOpen(false);
            setBreakdowns({});
            await load();
        } catch (e: any) {
            setErrorAlert({ visible: true, title: 'Could not add expense', message: e?.message || 'Please try again.' });
        } finally {
            setAddingExpense(false);
        }
    }, [focusedHousehold, load, myUserId]);

    const handlePayExpense = useCallback(async (expenseId: number) => {
        const token = await AsyncStorage.getItem('token');
        if (!token || !focusedHousehold) return;
        setPayingExpenseId(expenseId);
        try {
            await financeApi.payExpense(focusedHousehold.id, expenseId, token);
            setBreakdowns({});
            await load();
        } catch (e: any) {
            setErrorAlert({ visible: true, title: 'Could not pay expense', message: e?.message || 'Please try again.' });
        } finally {
            setPayingExpenseId(null);
        }
    }, [focusedHousehold, load]);

    const handleDeleteExpense = useCallback(async () => {
        if (!deleteTarget) return;
        const token = await AsyncStorage.getItem('token');
        if (!token || !focusedHousehold) return;
        setDeletingExpense(true);
        try {
            await financeApi.deleteExpense(focusedHousehold.id, deleteTarget.expense.id, token);
            setDeleteTarget(null);
            setBreakdowns({});
            await load();
        } catch (e: any) {
            setErrorAlert({ visible: true, title: 'Could not remove expense', message: e?.message || 'Please try again.' });
        } finally {
            setDeletingExpense(false);
        }
    }, [deleteTarget, focusedHousehold, load]);

    const handleSetRent = useCallback(async (amount: number) => {
        const token = await AsyncStorage.getItem('token');
        if (!token || !focusedHousehold) return;
        setSavingRent(true);
        try {
            const updated = await financeApi.setRentAmount(focusedHousehold.id, amount, token);
            setRent(updated);
            setRentModalOpen(false);
        } catch (e: any) {
            setErrorAlert({ visible: true, title: 'Could not update rent', message: e?.message || 'Please try again.' });
        } finally {
            setSavingRent(false);
        }
    }, [focusedHousehold]);

    const handlePayRent = useCallback(async () => {
        const token = await AsyncStorage.getItem('token');
        if (!token || !focusedHousehold) return;
        setPayingRent(true);
        try {
            await financeApi.markRentPaid(focusedHousehold.id, token);
            setRent(previous => previous ? { ...previous, paid: true } : previous);
        } catch (e: any) {
            setErrorAlert({ visible: true, title: 'Could not update rent', message: e?.message || 'Please try again.' });
        } finally {
            setPayingRent(false);
        }
    }, [focusedHousehold]);

    const handleToggleBreakdown = useCallback(async (otherUserId: number) => {
        if (expandedUserId === otherUserId) {
            setExpandedUserId(null);
            return;
        }
        setExpandedUserId(otherUserId);
        if (breakdowns[otherUserId]) return;
        const token = await AsyncStorage.getItem('token');
        if (!token || !focusedHousehold) return;
        setLoadingBreakdown(otherUserId);
        try {
            const items = await financeApi.getBreakdown(focusedHousehold.id, otherUserId, token);
            setBreakdowns(prev => ({ ...prev, [otherUserId]: items }));
        } catch {}
        finally { setLoadingBreakdown(null); }
    }, [expandedUserId, breakdowns, focusedHousehold]);

    const handleRemind = useCallback(async (debtorUserId: number) => {
        const token = await AsyncStorage.getItem('token');
        if (!token || !focusedHousehold) return;
        setReminding(debtorUserId);
        try {
            await financeApi.remindDebtor(focusedHousehold.id, debtorUserId, token);
            const key = `${focusedHousehold.id}_${debtorUserId}`;
            const sentAt = Date.now();
            const raw = await AsyncStorage.getItem(COOLDOWNS_KEY);
            const all: Record<string, number> = raw ? JSON.parse(raw) : {};
            all[key] = sentAt;
            await AsyncStorage.setItem(COOLDOWNS_KEY, JSON.stringify(all));
            setCooldowns(prev => ({ ...prev, [key]: sentAt }));
        } catch (e: any) {
            setErrorAlert({ visible: true, title: 'Could not send reminder', message: e?.message || 'Please try again.' });
        } finally {
            setReminding(null);
        }
    }, [focusedHousehold]);

    const memberById = (id: number) => members.find(m => m.id === id);
    const dueDay = rent?.due_day ?? 1;
    const dueLabel = `${dueDay}${ordinal(dueDay)} of each month`;
    const rentConfigured = (rent?.amount ?? 0) > 0;
    const rentShare = rentConfigured && members.length > 0 ? (rent?.amount ?? 0) / members.length : 0;
    const isOwner = ownerUserId === myUserId;

    const isOwed = myBalance > 0.01;
    const owes = myBalance < -0.01;

    const owedToMe = pairBalances.filter(b => b.amount > 0.001);
    const owedByMe = pairBalances.filter(b => b.amount < -0.001);

    return (
        <View style={styles.screen}>

            {/* ── Always-visible top: header only ── */}
            <View style={styles.topFixed}>
                <View style={styles.header}>
                    <View style={styles.headerCopy}>
                        <Text style={styles.headerTitle}>Costs</Text>
                        <Text style={styles.headerSub}>Track rent and shared expenses</Text>
                    </View>
                    <TouchableOpacity
                        style={styles.addExpenseButton}
                        onPress={() => setExpenseModalOpen(true)}
                        accessibilityRole="button"
                        accessibilityLabel="Add expense"
                    >
                        <Ionicons name="add" size={22} color="#fff" />
                    </TouchableOpacity>
                </View>
            </View>

            {/* ── Scrollable content ── */}
            <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, { paddingBottom: tabBarHeight + 16 }]}>

                {/* Expenses card — balance summary + per-person breakdown */}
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

                    {!loading && (owedToMe.length > 0 || owedByMe.length > 0) && (
                        <View style={styles.divider} />
                    )}

                    {!loading && owedToMe.length === 0 && owedByMe.length === 0 && (
                        <View style={styles.emptyRow}>
                            <Ionicons name="checkmark-circle-outline" size={20} color={Colors.success} />
                            <Text style={styles.emptyText}>All settled up</Text>
                        </View>
                    )}

                    {!loading && owedToMe.length > 0 && (
                        <>
                            <Text style={styles.sectionLabel}>OWED TO YOU</Text>
                            {owedToMe.map((pair, i) => {
                                const member = memberById(pair.other_user_id);
                                const name = member?.name || member?.email || `User #${pair.other_user_id}`;
                                const isExpanded = expandedUserId === pair.other_user_id;
                                const isLoadingThis = loadingBreakdown === pair.other_user_id;
                                const items = breakdowns[pair.other_user_id] ?? [];
                                const isReminding = reminding === pair.other_user_id;
                                const remaining = cooldownRemaining(pair.other_user_id);
                                const inCooldown = remaining > 0;
                                return (
                                    <View key={i}>
                                        <View style={styles.debtRow}>
                                            <TouchableOpacity
                                                style={styles.debtRowTappable}
                                                onPress={() => handleToggleBreakdown(pair.other_user_id)}
                                                activeOpacity={0.7}
                                            >
                                                <View style={[styles.debtAvatar, { backgroundColor: avatarColor(pair.other_user_id) }]}>
                                                    <Text style={styles.debtAvatarText}>{name[0].toUpperCase()}</Text>
                                                </View>
                                                <View style={styles.debtMiddle}>
                                                    <Text style={styles.debtName}>{name}</Text>
                                                    <Text style={[styles.debtAmount, styles.amountPositive]}>+€{pair.amount.toFixed(2)}</Text>
                                                </View>
                                                <Ionicons
                                                    name={isExpanded ? 'chevron-up' : 'chevron-down'}
                                                    size={16}
                                                    color={Colors.tabIconDefault}
                                                    style={{ marginRight: 4 }}
                                                />
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={[styles.remindBtn, inCooldown && styles.remindBtnCooldown]}
                                                onPress={() => handleRemind(pair.other_user_id)}
                                                disabled={isReminding || inCooldown}
                                                activeOpacity={0.75}
                                            >
                                                {isReminding ? (
                                                    <ActivityIndicator size="small" color={Colors.tint_dark} />
                                                ) : inCooldown ? (
                                                    <>
                                                        <Ionicons name="time-outline" size={14} color={Colors.tabIconDefault} />
                                                        <Text style={styles.remindBtnCooldownText}>{cooldownLabel(remaining)}</Text>
                                                    </>
                                                ) : (
                                                    <>
                                                        <Ionicons name="notifications-outline" size={14} color={Colors.tint_dark} />
                                                        <Text style={styles.remindBtnText}>Remind</Text>
                                                    </>
                                                )}
                                            </TouchableOpacity>
                                        </View>
                                        {isExpanded && (
                                            <View style={styles.breakdownContainer}>
                                                {isLoadingThis ? (
                                                    <ActivityIndicator size="small" color={Colors.tint_dark} style={{ marginVertical: 8 }} />
                                                ) : items.length === 0 ? (
                                                    <Text style={styles.breakdownEmpty}>No expense details found.</Text>
                                                ) : (
                                                    items.map((item, j) => {
                                                        const shopItems = shoppingItems(item.description || '');
                                                        const isShopping = shopItems.length > 0;
                                                        const isExpRow = expandedExpenses.has(item.expense_id);
                                                        return (
                                                            <View key={j} style={styles.breakdownRow}>
                                                                <View style={styles.breakdownLeft}>
                                                                    <TouchableOpacity
                                                                        style={styles.breakdownTitleRow}
                                                                        onPress={() => isShopping && toggleExpense(item.expense_id)}
                                                                        activeOpacity={isShopping ? 0.7 : 1}
                                                                    >
                                                                        <View style={styles.breakdownDescRow}>
                                                                            <Text style={styles.breakdownDesc} numberOfLines={1}>
                                                                                {isShopping ? 'Shopping' : (item.description || 'Expense')}
                                                                            </Text>
                                                                            {isShopping && (
                                                                                <Ionicons
                                                                                    name={isExpRow ? 'chevron-up' : 'chevron-down'}
                                                                                    size={13}
                                                                                    color={Colors.tabIconDefault}
                                                                                />
                                                                            )}
                                                                        </View>
                                                                        <Text style={styles.breakdownDate}>{item.date}</Text>
                                                                    </TouchableOpacity>
                                                                    {isShopping && isExpRow && (
                                                                        <View style={styles.shopItemList}>
                                                                            {shopItems.map((si, k) => (
                                                                                <View key={k} style={styles.shopItemRow}>
                                                                                    <View style={styles.shopItemDot} />
                                                                                    <Text style={styles.shopItemText}>{si}</Text>
                                                                                </View>
                                                                            ))}
                                                                        </View>
                                                                    )}
                                                                </View>
                                                                <Text style={[styles.breakdownAmount, styles.amountPositive]}>
                                                                    +€{item.amount.toFixed(2)}
                                                                </Text>
                                                            </View>
                                                        );
                                                    })
                                                )}
                                            </View>
                                        )}
                                    </View>
                                );
                            })}
                        </>
                    )}

                    {!loading && owedToMe.length > 0 && owedByMe.length > 0 && (
                        <View style={styles.divider} />
                    )}

                    {!loading && owedByMe.length > 0 && (
                        <>
                            <Text style={styles.sectionLabel}>YOU OWE</Text>
                            {owedByMe.map((pair, i) => {
                                const member = memberById(pair.other_user_id);
                                const name = member?.name || member?.email || `User #${pair.other_user_id}`;
                                const isSettling = settling === pair.other_user_id;
                                const isExpanded = expandedUserId === pair.other_user_id;
                                const isLoadingThis = loadingBreakdown === pair.other_user_id;
                                const items = breakdowns[pair.other_user_id] ?? [];
                                return (
                                    <View key={i}>
                                        <View style={styles.debtRow}>
                                            <TouchableOpacity
                                                style={styles.debtRowTappable}
                                                onPress={() => handleToggleBreakdown(pair.other_user_id)}
                                                activeOpacity={0.7}
                                            >
                                                <View style={[styles.debtAvatar, { backgroundColor: avatarColor(pair.other_user_id) }]}>
                                                    <Text style={styles.debtAvatarText}>{name[0].toUpperCase()}</Text>
                                                </View>
                                                <View style={styles.debtMiddle}>
                                                    <Text style={styles.debtName}>{name}</Text>
                                                    <Text style={styles.debtAmount}>€{Math.abs(pair.amount).toFixed(2)}</Text>
                                                </View>
                                                <Ionicons
                                                    name={isExpanded ? 'chevron-up' : 'chevron-down'}
                                                    size={16}
                                                    color={Colors.tabIconDefault}
                                                    style={{ marginRight: 8 }}
                                                />
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={[styles.settleBtn, isSettling && styles.settleBtnDisabled]}
                                                onPress={() => setSettleTarget(pair)}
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
                                        {isExpanded && (
                                            <View style={styles.breakdownContainer}>
                                                {isLoadingThis ? (
                                                    <ActivityIndicator size="small" color={Colors.tint_dark} style={{ marginVertical: 8 }} />
                                                ) : items.length === 0 ? (
                                                    <Text style={styles.breakdownEmpty}>No expense details found.</Text>
                                                ) : (
                                                    items.map((item, j) => {
                                                        const shopItems = shoppingItems(item.description || '');
                                                        const isShopping = shopItems.length > 0;
                                                        const isExpRow = expandedExpenses.has(item.expense_id);
                                                        return (
                                                            <View key={j} style={styles.breakdownRow}>
                                                                <View style={styles.breakdownLeft}>
                                                                    <TouchableOpacity
                                                                        style={styles.breakdownTitleRow}
                                                                        onPress={() => isShopping && toggleExpense(item.expense_id)}
                                                                        activeOpacity={isShopping ? 0.7 : 1}
                                                                    >
                                                                        <View style={styles.breakdownDescRow}>
                                                                            <Text style={styles.breakdownDesc} numberOfLines={1}>
                                                                                {isShopping ? 'Shopping' : (item.description || 'Expense')}
                                                                            </Text>
                                                                            {isShopping && (
                                                                                <Ionicons
                                                                                    name={isExpRow ? 'chevron-up' : 'chevron-down'}
                                                                                    size={13}
                                                                                    color={Colors.tabIconDefault}
                                                                                />
                                                                            )}
                                                                        </View>
                                                                        <Text style={styles.breakdownDate}>{item.date}</Text>
                                                                    </TouchableOpacity>
                                                                    {isShopping && isExpRow && (
                                                                        <View style={styles.shopItemList}>
                                                                            {shopItems.map((si, k) => (
                                                                                <View key={k} style={styles.shopItemRow}>
                                                                                    <View style={styles.shopItemDot} />
                                                                                    <Text style={styles.shopItemText}>{si}</Text>
                                                                                </View>
                                                                            ))}
                                                                        </View>
                                                                    )}
                                                                </View>
                                                                <Text style={styles.breakdownAmount}>
                                                                    €{item.amount.toFixed(2)}
                                                                </Text>
                                                            </View>
                                                        );
                                                    })
                                                )}
                                            </View>
                                        )}
                                    </View>
                                );
                            })}
                        </>
                    )}
                </View>

                {/* Expense history */}
                <View style={styles.card}>
                    <View style={styles.cardTop}>
                        <View style={styles.cardIconWrap}>
                            <Ionicons name="receipt-outline" size={18} color={Colors.tint_dark} />
                        </View>
                        <Text style={styles.cardTitle}>Expense history</Text>
                    </View>

                    {expenses.length === 0 ? (
                        <View style={styles.emptyRow}>
                            <Ionicons name="receipt-outline" size={19} color={Colors.tabIconDefault} />
                            <Text style={styles.emptyText}>No expenses yet</Text>
                        </View>
                    ) : expenses.map((detail, index) => {
                        const expense = detail.expense;
                        const payer = memberById(expense.paid_by_user_id);
                        const payerName = expense.paid_by_user_id === myUserId
                            ? 'You'
                            : payer?.name || payer?.email || `User #${expense.paid_by_user_id}`;
                        const myShare = detail.shares.find(share => share.user_id === myUserId);
                        const isPayer = expense.paid_by_user_id === myUserId;
                        const remaining = myShare
                            ? Math.max(0, myShare.amount - myShare.paid_amount)
                            : 0;
                        const paidShares = detail.shares.filter(share => share.paid).length;
                        const status = detail.fully_paid
                            ? 'Paid'
                            : isPayer
                                ? `${paidShares}/${detail.shares.length} paid`
                                : myShare?.paid
                                    ? 'Paid'
                                    : myShare
                                        ? `You owe €${remaining.toFixed(2)}`
                                        : 'Not split with you';
                        const canPay = !!myShare && !isPayer && !myShare.paid;
                        const isPaying = payingExpenseId === expense.id;

                        return (
                            <View key={expense.id}>
                                {index > 0 && <View style={styles.divider} />}
                                <View style={styles.expenseHistoryRow}>
                                    <View style={styles.expenseHistoryMain}>
                                        <Text style={styles.expenseHistoryTitle} numberOfLines={1}>
                                            {expense.description || 'Expense'}
                                        </Text>
                                        <Text style={styles.expenseHistoryMeta} numberOfLines={1}>
                                            {expense.date} · Paid by {payerName}
                                        </Text>
                                        <Text style={[
                                            styles.expenseHistoryStatus,
                                            detail.fully_paid || myShare?.paid ? styles.amountPositive : null,
                                        ]}>
                                            {status}
                                        </Text>
                                    </View>
                                    <View style={styles.expenseHistoryActions}>
                                        <Text style={styles.expenseHistoryAmount}>€{expense.amount.toFixed(2)}</Text>
                                        {canPay && (
                                            <TouchableOpacity
                                                style={[styles.expensePayButton, isPaying && styles.settleBtnDisabled]}
                                                onPress={() => handlePayExpense(expense.id)}
                                                disabled={isPaying}
                                            >
                                                {isPaying
                                                    ? <ActivityIndicator size="small" color="#fff" />
                                                    : <Text style={styles.expensePayButtonText}>Pay</Text>}
                                            </TouchableOpacity>
                                        )}
                                        {isPayer && detail.fully_paid && (
                                            <TouchableOpacity
                                                style={styles.deleteExpenseButton}
                                                onPress={() => setDeleteTarget(detail)}
                                                accessibilityRole="button"
                                                accessibilityLabel={`Remove ${expense.description}`}
                                            >
                                                <Ionicons name="trash-outline" size={17} color={Colors.error} />
                                            </TouchableOpacity>
                                        )}
                                    </View>
                                </View>
                            </View>
                        );
                    })}
                </View>

                {/* Monthly rent */}
                <View style={styles.card}>
                    <View style={styles.rentTop}>
                        <View style={styles.cardIconWrap}>
                            <Ionicons name="home" size={18} color={Colors.tint_dark} />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.rentLabel}>Monthly Rent</Text>
                            <Text style={styles.rentTotal}>
                                {rentConfigured ? `€${rent!.amount.toFixed(2)}` : 'Not set'}
                            </Text>
                        </View>
                        {rentConfigured && (
                            <View style={[styles.statusBadge, rent?.paid && styles.statusBadgePositive]}>
                                <Text style={[styles.statusText, rent?.paid && styles.statusTextPositive]}>
                                    {rent?.paid ? 'Paid' : 'Unpaid'}
                                </Text>
                            </View>
                        )}
                        {isOwner && (
                            <TouchableOpacity
                                style={styles.rentSettingsButton}
                                onPress={() => setRentModalOpen(true)}
                                accessibilityRole="button"
                                accessibilityLabel="Set monthly rent"
                            >
                                <Ionicons name="settings-outline" size={19} color={Colors.tint_dark} />
                            </TouchableOpacity>
                        )}
                    </View>

                    {rentConfigured ? (
                        <>
                            <View style={styles.divider} />

                            <View style={styles.infoRow}>
                                <View style={styles.infoLeft}>
                                    <Ionicons name="person-outline" size={15} color={Colors.tabIconDefault} />
                                    <Text style={styles.infoLabel}>Your share</Text>
                                </View>
                                <Text style={styles.infoValue}>€{rentShare.toFixed(2)}</Text>
                            </View>

                            <View style={styles.infoRow}>
                                <View style={styles.infoLeft}>
                                    <Ionicons name="people-outline" size={15} color={Colors.tabIconDefault} />
                                    <Text style={styles.infoLabel}>Split between</Text>
                                </View>
                                <Text style={styles.infoValue}>{members.length} people</Text>
                            </View>

                            <View style={styles.infoRow}>
                                <View style={styles.infoLeft}>
                                    <Ionicons name="calendar-outline" size={15} color={Colors.tabIconDefault} />
                                    <Text style={styles.infoLabel}>Due date</Text>
                                </View>
                                <Text style={styles.infoValue}>{dueLabel}</Text>
                            </View>

                            {!rent?.paid && (
                                <TouchableOpacity
                                    style={[styles.rentPayButton, payingRent && styles.settleBtnDisabled]}
                                    onPress={handlePayRent}
                                    disabled={payingRent}
                                >
                                    {payingRent ? (
                                        <ActivityIndicator size="small" color="#fff" />
                                    ) : (
                                        <>
                                            <Ionicons name="checkmark-circle-outline" size={18} color="#fff" />
                                            <Text style={styles.rentPayButtonText}>Mark your share paid</Text>
                                        </>
                                    )}
                                </TouchableOpacity>
                            )}
                        </>
                    ) : (
                        <Text style={styles.rentEmptyText}>
                            {isOwner
                                ? 'Set the monthly total to divide it equally across the household.'
                                : 'The household owner has not set the monthly rent yet.'}
                        </Text>
                    )}
                </View>

            </ScrollView>

            <AddExpenseModal
                visible={expenseModalOpen}
                members={members}
                currentUserId={myUserId}
                submitting={addingExpense}
                onClose={() => setExpenseModalOpen(false)}
                onSubmit={handleAddExpense}
            />

            <RentAmountModal
                visible={rentModalOpen}
                currentAmount={rent?.amount ?? 0}
                submitting={savingRent}
                onClose={() => setRentModalOpen(false)}
                onSubmit={handleSetRent}
            />

            <AlertModal
                visible={settleTarget !== null}
                title="Mark debt as paid?"
                message={
                    settleTarget
                        ? `Confirm you paid €${Math.abs(settleTarget.amount).toFixed(2)} to ${
                              memberById(settleTarget.other_user_id)?.name
                              || memberById(settleTarget.other_user_id)?.email
                              || `User #${settleTarget.other_user_id}`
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
                visible={deleteTarget !== null}
                title="Remove paid expense?"
                message={
                    deleteTarget
                        ? `"${deleteTarget.expense.description}" is fully paid. Removing it will also remove its completed payment records.`
                        : ''
                }
                confirmLabel={deletingExpense ? 'Removing...' : 'Remove'}
                confirmDanger
                onClose={() => setDeleteTarget(null)}
                onConfirm={handleDeleteExpense}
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
        paddingTop: 12,
        paddingBottom: 4,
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
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 4,
        paddingVertical: 4,
        gap: 12,
    },
    headerCopy: {
        flex: 1,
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
    addExpenseButton: {
        width: 42,
        height: 42,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: Colors.tint_dark,
    },
    // Shared card
    card: {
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
    remindBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        borderWidth: 1.5,
        borderColor: Colors.tint_dark,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 14,
        minWidth: 76,
        justifyContent: 'center',
    },
    remindBtnCooldown: {
        borderColor: Colors.icon,
    },
    remindBtnText: {
        color: Colors.tint_dark,
        fontSize: 12,
        fontWeight: '700',
    },
    remindBtnCooldownText: {
        color: Colors.tabIconDefault,
        fontSize: 12,
        fontWeight: '600',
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
    debtRowTappable: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    // Breakdown
    breakdownContainer: {
        marginTop: 4,
        marginBottom: 4,
        gap: 6,
    },
    breakdownRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        backgroundColor: Colors.background_light,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        gap: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.07,
        shadowRadius: 3,
        elevation: 2,
    },
    breakdownLeft: {
        flex: 1,
        gap: 2,
    },
    breakdownTitleRow: {
        gap: 2,
    },
    breakdownDescRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    breakdownDesc: {
        fontSize: 13,
        fontWeight: '500',
        color: Colors.text,
        flexShrink: 1,
    },
    breakdownDate: {
        fontSize: 11,
        color: Colors.tabIconDefault,
    },
    breakdownAmount: {
        fontSize: 13,
        fontWeight: '700',
        color: Colors.error,
        paddingTop: 2,
    },
    breakdownEmpty: {
        fontSize: 12,
        color: Colors.tabIconDefault,
        fontStyle: 'italic',
        paddingVertical: 4,
    },
    shopItemList: {
        marginTop: 6,
        gap: 4,
    },
    shopItemRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    shopItemDot: {
        width: 5,
        height: 5,
        borderRadius: 3,
        backgroundColor: Colors.tabIconDefault,
    },
    shopItemText: {
        fontSize: 12,
        color: Colors.tabIconDefault,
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
    // Expense history
    expenseHistoryRow: {
        minHeight: 76,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    expenseHistoryMain: {
        flex: 1,
        minWidth: 0,
        gap: 3,
    },
    expenseHistoryTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: Colors.text,
    },
    expenseHistoryMeta: {
        fontSize: 11,
        color: Colors.tabIconDefault,
    },
    expenseHistoryStatus: {
        fontSize: 12,
        fontWeight: '600',
        color: Colors.error,
    },
    expenseHistoryActions: {
        minWidth: 64,
        alignItems: 'flex-end',
        gap: 6,
    },
    expenseHistoryAmount: {
        fontSize: 14,
        fontWeight: '700',
        color: Colors.text,
    },
    expensePayButton: {
        minWidth: 58,
        height: 30,
        paddingHorizontal: 12,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: Colors.success,
    },
    expensePayButtonText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#fff',
    },
    deleteExpenseButton: {
        width: 32,
        height: 32,
        alignItems: 'center',
        justifyContent: 'center',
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
    rentSettingsButton: {
        width: 36,
        height: 36,
        alignItems: 'center',
        justifyContent: 'center',
    },
    rentEmptyText: {
        fontSize: 13,
        lineHeight: 19,
        color: Colors.tabIconDefault,
    },
    rentPayButton: {
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        borderRadius: 8,
        backgroundColor: Colors.success,
    },
    rentPayButtonText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#fff',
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
