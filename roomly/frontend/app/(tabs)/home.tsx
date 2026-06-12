import React, { useCallback, useRef, useState } from 'react';
import {
    View, Text, StyleSheet,
    TouchableOpacity, ActivityIndicator, Animated, Image,
} from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter, useFocusEffect } from 'expo-router';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts } from '../../src/constants/theme';
import { choreApi, Chore } from '../../src/api/chore';
import { getChoreImage, DEFAULT_CHORE_ICON } from '../../src/constants/choreIcons';
import { financeApi, PairBalance } from '../../src/api/finance';
import { householdApi, HouseholdMember } from '../../src/api/household';
import { useHousehold } from '../../src/context/HouseholdContext';

const AVATAR_COLORS = ['#3ec7b9', '#008080', '#d2b48c', '#83d593', '#5a4343', '#7c9408'];
function avatarColor(id: number) { return AVATAR_COLORS[id % AVATAR_COLORS.length]; }

const OVERDUE = '#e8954a';

function getToday(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getCurrentWeek(): string {
    const now = new Date();
    const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    const day = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - day);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
    return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

function getWeekStart(): string {
    const now = new Date();
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const day = d.getDay() || 7;
    d.setDate(d.getDate() - day + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getGreeting(): string {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 18) return 'Good afternoon';
    return 'Good evening';
}

function getWarmPhrase(
    done: number,
    total: number,
    overdueCount: number,
    isOwed: boolean,
    owes: boolean,
    loading: boolean,
    expensesLoading: boolean,
): string | null {
    if (loading || expensesLoading) return null;
    const allDone = total > 0 && done === total;
    const nothingToday = total === 0;
    const allClear = !isOwed && !owes;
    if (allDone && allClear) return 'Your home is flowing beautifully today';
    if (allDone && isOwed) return "All tasks done — and the money's heading your way";
    if (allDone && owes) return 'Smashed your tasks! Time to settle up with the crew';
    if (nothingToday && allClear) return 'A peaceful day ahead — savour the calm';
    if (nothingToday && isOwed) return 'Free day and you\'re owed some cash — nice';
    if (nothingToday) return 'Nothing on your plate today, enjoy the breather';
    if (overdueCount > 0 && done === 0) return 'A few things from before are waiting for you';
    if (overdueCount > 0) return 'Good progress — still a couple of things from before';
    if (total - done === 1) return "One last task and you're done — so close!";
    if (done > 0) return 'Great momentum — keep that energy going!';
    return "Let's make today a good one";
}

interface TodayTask {
    assignmentId: number;
    choreId: number;
    name: string;
    description: string;
    completed: boolean;
    day: string;
    isOverdue: boolean;
    icon: string;
}

function HomeTaskCard({ task, completing, onToggle }: {
    task: TodayTask;
    completing: number | null;
    onToggle: (task: TodayTask) => void;
}) {
    const showOverdue = task.isOverdue && !task.completed;
    const btnScale = useRef(new Animated.Value(1)).current;
    const exitOpacity = useRef(new Animated.Value(1)).current;
    const exitTranslate = useRef(new Animated.Value(0)).current;
    const animating = useRef(false);

    const handlePress = () => {
        if (completing !== null || animating.current) return;
        animating.current = true;
        Animated.sequence([
            Animated.spring(btnScale, { toValue: 1.35, useNativeDriver: true, speed: 60, bounciness: 0 }),
            Animated.spring(btnScale, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 12 }),
        ]).start();
        Animated.parallel([
            Animated.timing(exitOpacity, { toValue: 0, duration: 280, delay: 120, useNativeDriver: true }),
            Animated.timing(exitTranslate, { toValue: 36, duration: 280, delay: 120, useNativeDriver: true }),
        ]).start(() => {
            animating.current = false;
            onToggle(task);
        });
    };

    return (
        <Animated.View style={[
            styles.taskCard,
            showOverdue && styles.taskCardOverdue,
            { opacity: exitOpacity, transform: [{ translateX: exitTranslate }] },
        ]}>
            <View style={styles.taskIcon}>
                <Image source={getChoreImage(task.icon)} style={{ width: 20, height: 20, tintColor: Colors.tint_dark }} />
            </View>
            <View style={styles.taskInfo}>
                <Text style={styles.taskName}>{task.name}</Text>
                {!!task.description && (
                    <Text style={styles.taskDesc} numberOfLines={1}>{task.description}</Text>
                )}
                {showOverdue && <Text style={styles.overdueLabel}>Overdue</Text>}
            </View>
            <TouchableOpacity onPress={handlePress} disabled={completing === task.assignmentId} activeOpacity={0.8}>
                <Animated.View style={[
                    showOverdue ? styles.completeBtnOverdue : styles.completeBtn,
                    { transform: [{ scale: btnScale }] },
                ]}>
                    {completing === task.assignmentId && (
                        <ActivityIndicator size="small" color={Colors.success} />
                    )}
                </Animated.View>
            </TouchableOpacity>
        </Animated.View>
    );
}


export default function HomeScreen() {
    const router = useRouter();
    const { focusedHousehold } = useHousehold();
    const tabBarHeight = useBottomTabBarHeight();
    const [userName, setUserName] = useState('');
    const [todayTasks, setTodayTasks] = useState<TodayTask[]>([]);
    const [loading, setLoading] = useState(true);
    const [completing, setCompleting] = useState<number | null>(null);
    const [myBalance, setMyBalance] = useState(0);
    const [pairBalances, setPairBalances] = useState<PairBalance[]>([]);
    const [members, setMembers] = useState<HouseholdMember[]>([]);
    const [expensesLoading, setExpensesLoading] = useState(true);

    const load = useCallback(async () => {
        setLoading(true);
        const token = await AsyncStorage.getItem('token');
        const userRaw = await AsyncStorage.getItem('user');
        if (userRaw) {
            const u = JSON.parse(userRaw);
            setUserName(u.name || u.email?.split('@')[0] || '');
        }
        if (!token || !focusedHousehold) {
            setLoading(false);
            return;
        }

        const today = getToday();
        const storedAccess = await AsyncStorage.getItem(`household_access_date_${focusedHousehold.id}`);
        const accessDate = storedAccess ?? getWeekStart();
        const userId = userRaw ? JSON.parse(userRaw).id : null;

        try {
            const week = getCurrentWeek();
            const chores = await choreApi.getHouseholdChores(focusedHousehold.id, token);
            const assignments = chores.length > 0
                ? await choreApi.getSchedule(focusedHousehold.id, week, token).catch(() => [])
                : [];
            const choreMap = new Map<number, Chore>(chores.map(c => [c.id, c]));

            const tasks: TodayTask[] = assignments
                .filter(a => a.assigned_to_user_id === userId)
                .filter(a => !a.day || a.day === today || (a.day < today && a.day >= accessDate))
                .map(a => {
                    const chore = choreMap.get(a.chore_id);
                    if (!chore) return null;
                    return {
                        assignmentId: a.id,
                        choreId: a.chore_id,
                        name: chore.name,
                        description: chore.description,
                        completed: a.completed,
                        day: a.day ?? '',
                        isOverdue: !!a.day && a.day < today && a.day >= accessDate,
                        icon: chore.icon || DEFAULT_CHORE_ICON,
                    };
                })
                .filter((t): t is TodayTask => t !== null)
                .sort((a, b) => {
                    if (a.completed !== b.completed) return Number(a.completed) - Number(b.completed);
                    if (a.isOverdue !== b.isOverdue) return Number(b.isOverdue) - Number(a.isOverdue);
                    return 0;
                });

            setTodayTasks(tasks);
        } catch (err) {
            console.error('Home load error:', err);
        } finally {
            setLoading(false);
        }

        setExpensesLoading(true);
        try {
            const [balances, pairs, hh] = await Promise.all([
                financeApi.getBalance(focusedHousehold.id, token),
                financeApi.getPairwiseBalances(focusedHousehold.id, token),
                householdApi.getHousehold(focusedHousehold.id, token),
            ]);
            const userRawAgain = await AsyncStorage.getItem('user');
            const uid = userRawAgain ? JSON.parse(userRawAgain).id : null;
            const myBal = balances.find(b => b.user_id === uid);
            setMyBalance(myBal?.amount ?? 0);
            setPairBalances(pairs);
            setMembers(hh.members);
        } catch (err) {
            console.warn('Expenses load failed:', err);
        } finally {
            setExpensesLoading(false);
        }
    }, [focusedHousehold]);

    useFocusEffect(useCallback(() => { load(); }, [load]));

    const handleToggle = async (task: TodayTask) => {
        if (!focusedHousehold || completing !== null) return;
        const token = await AsyncStorage.getItem('token');
        if (!token) return;
        setCompleting(task.assignmentId);
        try {
            await choreApi.completeAssignment(focusedHousehold.id, task.assignmentId, token);
            // Optimistic update — mark locally so no full reload is needed.
            // The tasks tab will sync via useFocusEffect when navigated to.
            setTodayTasks(prev =>
                prev.map(t => t.assignmentId === task.assignmentId ? { ...t, completed: true } : t)
            );
        } catch { } finally {
            setCompleting(null);
        }
    };

    const done = todayTasks.filter(t => t.completed).length;
    const total = todayTasks.length;
    const allDone = total > 0 && done === total;
    const progress = total > 0 ? done / total : 0;
    const overdueCount = todayTasks.filter(t => t.isOverdue && !t.completed).length;

    const memberById = (id: number) => members.find(m => m.id === id);
    const isOwed = myBalance > 0.01;
    const owes = myBalance < -0.01;
    const owedToMe = pairBalances.filter(b => b.amount > 0.001).slice(0, 3);
    const owedByMe = pairBalances.filter(b => b.amount < -0.001).slice(0, 3);

    return (
        <ScrollView
            style={styles.screen}
            contentContainerStyle={[styles.content, { paddingBottom: tabBarHeight + 16 }]}
            overScrollMode="never"
        >
            {/* Greeting */}
            <View style={styles.greeting}>
                <Text style={styles.greetingLine}>{getGreeting()},</Text>
                <Text style={styles.greetingName} numberOfLines={1}>{userName || 'there'}</Text>
                {(() => {
                    const phrase = getWarmPhrase(done, total, overdueCount, isOwed, owes, loading, expensesLoading);
                    return phrase ? (
                        <View style={styles.greetingPhraseWrap}>
                            <Ionicons name="sparkles" size={12} color={Colors.tint_dark} />
                            <Text style={styles.greetingPhrase}>{phrase}</Text>
                        </View>
                    ) : null;
                })()}
            </View>

            {/* Today's Tasks card */}
            <View style={styles.card}>
                <View style={styles.cardHeader}>
                    <Text style={styles.cardTitle}>Today&apos;s Tasks</Text>
                    {!loading && total > 0 && (
                        <Text style={[styles.cardCount, allDone && styles.cardCountDone]}>
                            {done}/{total} done
                        </Text>
                    )}
                </View>

                {total > 0 && (
                    <View style={styles.progressBar}>
                        <View style={[
                            styles.progressFill,
                            { width: `${progress * 100}%` as any },
                            allDone && styles.progressFillDone,
                        ]} />
                    </View>
                )}

                {loading && todayTasks.length === 0 ? (
                    <ActivityIndicator color={Colors.tint_dark} style={{ marginVertical: 24 }} />
                ) : total === 0 ? (
                    <View style={styles.centeredState}>
                        <Ionicons name="calendar-outline" size={32} color={Colors.background_dark} />
                        <Text style={styles.centeredStateText}>Nothing scheduled for today</Text>
                    </View>
                ) : allDone ? (
                    <View style={styles.centeredState}>
                        <Ionicons name="checkmark-done-circle" size={34} color={Colors.success} />
                        <Text style={[styles.centeredStateText, { color: Colors.success }]}>All done for today!</Text>
                    </View>
                ) : (
                    <View style={styles.taskList}>
                        {todayTasks.filter(t => !t.completed).map(task => (
                            <HomeTaskCard key={task.assignmentId} task={task} completing={completing} onToggle={handleToggle} />
                        ))}
                    </View>
                )}

                <TouchableOpacity
                    style={styles.seeAll}
                    onPress={() => router.push('/(tabs)/tasks')}
                    activeOpacity={0.7}
                >
                    <Text style={styles.seeAllText}>See all tasks</Text>
                    <Ionicons name="chevron-forward" size={14} color={Colors.tint_dark} />
                </TouchableOpacity>
            </View>

            {/* Expenses card */}
            <View style={styles.card}>
                {/* Header row — icon + title grouped left */}
                <View style={styles.expTitleRow}>
                    <View style={styles.expIconWrap}>
                        <Ionicons name="wallet-outline" size={16} color={Colors.tint_dark} />
                    </View>
                    <Text style={styles.cardTitle}>Expenses</Text>
                </View>

                {expensesLoading ? (
                    <ActivityIndicator color={Colors.tint_dark} style={{ marginVertical: 28 }} />
                ) : (
                    <>
                        {/* Balance hero */}
                        <View style={[
                            styles.expHero,
                            isOwed && styles.expHeroPositive,
                            owes && styles.expHeroNegative,
                        ]}>
                            <View style={styles.expHeroLeft}>
                                <Text style={styles.expHeroLabel}>YOUR BALANCE</Text>
                                <Text style={[
                                    styles.expHeroAmount,
                                    isOwed && styles.expHeroAmountPositive,
                                    owes && styles.expHeroAmountNegative,
                                ]}>
                                    {isOwed
                                        ? `+€${myBalance.toFixed(2)}`
                                        : owes
                                            ? `-€${Math.abs(myBalance).toFixed(2)}`
                                            : '€0.00'}
                                </Text>
                            </View>
                            <View style={[
                                styles.expStatusPill,
                                isOwed && styles.expStatusPillPositive,
                                owes && styles.expStatusPillNegative,
                            ]}>
                                <Text style={[
                                    styles.expStatusText,
                                    isOwed && styles.expStatusTextPositive,
                                    owes && styles.expStatusTextNegative,
                                ]}>
                                    {isOwed ? 'Owed to you' : owes ? 'You owe' : 'All clear'}
                                </Text>
                            </View>
                        </View>

                        {/* Debt rows */}
                        {owedToMe.length === 0 && owedByMe.length === 0 ? (
                            <View style={[styles.centeredState, { paddingVertical: 10 }]}>
                                <Ionicons name="checkmark-circle" size={28} color={Colors.success} />
                                <Text style={[styles.centeredStateText, { color: Colors.success }]}>All settled up</Text>
                            </View>
                        ) : (
                            <View style={styles.expList}>
                                {owedToMe.length > 0 && (
                                    <View style={styles.expSection}>
                                        <Text style={styles.expSectionLabel}>OWED TO YOU</Text>
                                        {owedToMe.map((pair, i) => {
                                            const member = memberById(pair.other_user_id);
                                            const name = member?.name || member?.email || `User #${pair.other_user_id}`;
                                            return (
                                                <View key={i} style={styles.expRow}>
                                                    <View style={[styles.expAvatar, { backgroundColor: avatarColor(pair.other_user_id) }]}>
                                                        <Text style={styles.expAvatarText}>{name[0].toUpperCase()}</Text>
                                                    </View>
                                                    <Text style={styles.expName} numberOfLines={1}>{name}</Text>
                                                    <View style={styles.expAmountPill}>
                                                        <Text style={styles.expAmountPillTextPos}>+€{pair.amount.toFixed(2)}</Text>
                                                    </View>
                                                </View>
                                            );
                                        })}
                                    </View>
                                )}
                                {owedToMe.length > 0 && owedByMe.length > 0 && (
                                    <View style={styles.expDivider} />
                                )}
                                {owedByMe.length > 0 && (
                                    <View style={styles.expSection}>
                                        <Text style={styles.expSectionLabel}>YOU OWE</Text>
                                        {owedByMe.map((pair, i) => {
                                            const member = memberById(pair.other_user_id);
                                            const name = member?.name || member?.email || `User #${pair.other_user_id}`;
                                            return (
                                                <View key={i} style={styles.expRow}>
                                                    <View style={[styles.expAvatar, { backgroundColor: avatarColor(pair.other_user_id) }]}>
                                                        <Text style={styles.expAvatarText}>{name[0].toUpperCase()}</Text>
                                                    </View>
                                                    <Text style={styles.expName} numberOfLines={1}>{name}</Text>
                                                    <View style={[styles.expAmountPill, styles.expAmountPillNeg]}>
                                                        <Text style={styles.expAmountPillTextNeg}>-€{Math.abs(pair.amount).toFixed(2)}</Text>
                                                    </View>
                                                </View>
                                            );
                                        })}
                                    </View>
                                )}
                            </View>
                        )}
                    </>
                )}

                <TouchableOpacity
                    style={styles.seeAll}
                    onPress={() => router.push('/(tabs)/costs')}
                    activeOpacity={0.7}
                >
                    <Text style={styles.seeAllText}>See all expenses</Text>
                    <Ionicons name="chevron-forward" size={14} color={Colors.tint_dark} />
                </TouchableOpacity>
            </View>

        </ScrollView>
    );
}

const styles = StyleSheet.create({
    screen: {
        flex: 1,
        backgroundColor: Colors.background_light,
    },
    content: {
        padding: 20,
        gap: 12,
    },
    greeting: {
        paddingHorizontal: 4,
        paddingBottom: 8,
    },
    greetingLine: {
        fontSize: 15,
        color: Colors.tabIconDefault,
    },
    greetingName: {
        fontSize: 30,
        fontFamily: Fonts.sifonn,
        color: Colors.text,
        marginTop: 2,
    },
    greetingPhraseWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: 6,
        marginTop: 10,
        backgroundColor: '#e6f5f2',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 20,
        maxWidth: '100%',
    },
    greetingPhrase: {
        fontSize: 13,
        fontWeight: '600',
        color: Colors.tint_dark,
        flexShrink: 1,
    },
    card: {
        backgroundColor: Colors.background,
        borderRadius: 18,
        padding: 20,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.06,
        shadowRadius: 4,
        elevation: 2,
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    cardTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: Colors.text,
    },
    cardCount: {
        fontSize: 13,
        fontWeight: '600',
        color: Colors.tint_dark,
    },
    cardCountDone: {
        color: Colors.success,
    },
    progressBar: {
        height: 6,
        backgroundColor: Colors.background_dark,
        borderRadius: 3,
        marginTop: 12,
        marginBottom: 4,
        overflow: 'hidden',
    },
    progressFill: {
        height: 6,
        borderRadius: 3,
        backgroundColor: Colors.tint_dark,
    },
    progressFillDone: {
        backgroundColor: Colors.success,
    },
    taskList: {
        marginTop: 14,
        gap: 10,
    },
    separator: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginVertical: 2,
    },
    separatorLine: {
        flex: 1,
        height: 1,
        backgroundColor: Colors.background_dark,
    },
    separatorText: {
        fontSize: 11,
        fontWeight: '600',
        color: Colors.tabIconDefault,
        textTransform: 'uppercase',
        letterSpacing: 0.8,
    },
    // ── TaskCard (mirrors tasks.tsx) ──
    taskCard: {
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
    taskCardOverdue: {
        borderLeftWidth: 3,
        borderLeftColor: OVERDUE,
    },
    taskIcon: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: Colors.background,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    taskIconDone: {
        opacity: 0.45,
    },
    taskInfo: {
        flex: 1,
        gap: 4,
    },
    taskName: {
        fontSize: 14,
        fontWeight: '600',
        color: Colors.text,
    },
    taskNameDone: {
        color: Colors.tabIconDefault,
        textDecorationLine: 'line-through',
    },
    taskDesc: {
        fontSize: 12,
        color: Colors.tabIconDefault,
    },
    overdueLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: OVERDUE,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    completeBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        borderWidth: 2,
        borderColor: Colors.success_light,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    completeBtnOverdue: {
        width: 32,
        height: 32,
        borderRadius: 16,
        borderWidth: 2,
        borderColor: OVERDUE,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    completeBtnDone: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: Colors.success_light,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    // ── States ──
    centeredState: {
        alignItems: 'center',
        paddingVertical: 24,
        gap: 8,
    },
    centeredStateText: {
        fontSize: 14,
        color: Colors.tabIconDefault,
        textAlign: 'center',
    },
    seeAll: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        marginTop: 16,
        paddingTop: 14,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: Colors.background_dark,
    },
    seeAllText: {
        fontSize: 13,
        fontWeight: '600',
        color: Colors.tint_dark,
    },
    // Expenses widget
    expTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    expIconWrap: {
        width: 28,
        height: 28,
        borderRadius: 8,
        backgroundColor: Colors.background_light,
        alignItems: 'center',
        justifyContent: 'center',
    },
    expHero: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: Colors.background_light,
        borderRadius: 14,
        paddingHorizontal: 16,
        paddingVertical: 16,
        marginTop: 14,
    },
    expHeroPositive: { backgroundColor: '#eaf7ee' },
    expHeroNegative: { backgroundColor: '#fdeaea' },
    expHeroLeft: {
        gap: 4,
    },
    expHeroLabel: {
        fontSize: 10,
        fontWeight: '700',
        color: Colors.tabIconDefault,
        textTransform: 'uppercase',
        letterSpacing: 0.9,
    },
    expHeroAmount: {
        fontFamily: Fonts.sifonn,
        fontSize: 26,
        color: Colors.text,
    },
    expHeroAmountPositive: { color: Colors.success },
    expHeroAmountNegative: { color: Colors.error },
    expStatusPill: {
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 20,
        backgroundColor: Colors.background_dark,
    },
    expStatusPillPositive: { backgroundColor: '#c6ebd2' },
    expStatusPillNegative: { backgroundColor: '#f5c6c6' },
    expStatusText: {
        fontSize: 12,
        fontWeight: '700',
        color: Colors.tabIconDefault,
    },
    expStatusTextPositive: { color: Colors.success },
    expStatusTextNegative: { color: Colors.error },
    expList: {
        marginTop: 16,
        gap: 12,
    },
    expSection: {
        gap: 8,
    },
    expSectionLabel: {
        fontSize: 10,
        fontWeight: '700',
        color: Colors.tabIconDefault,
        textTransform: 'uppercase',
        letterSpacing: 0.9,
    },
    expRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    expAvatar: {
        width: 34,
        height: 34,
        borderRadius: 17,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    expAvatarText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#fff',
    },
    expName: {
        flex: 1,
        fontSize: 14,
        fontWeight: '500',
        color: Colors.text,
    },
    expAmountPill: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 20,
        backgroundColor: '#eaf7ee',
    },
    expAmountPillNeg: { backgroundColor: '#fdeaea' },
    expAmountPillTextPos: {
        fontSize: 13,
        fontWeight: '700',
        color: Colors.success,
    },
    expAmountPillTextNeg: {
        fontSize: 13,
        fontWeight: '700',
        color: Colors.error,
    },
    expDivider: {
        height: 1,
        backgroundColor: Colors.background_dark,
    },
});
