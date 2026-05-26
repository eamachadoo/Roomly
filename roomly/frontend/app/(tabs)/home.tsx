import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    View, Text, ScrollView, StyleSheet,
    TouchableOpacity, ActivityIndicator, Animated,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts } from '../../src/constants/theme';
import { choreApi, Chore } from '../../src/api/chore';
import { useHousehold } from '../../src/context/HouseholdContext';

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

interface TodayTask {
    assignmentId: number;
    choreId: number;
    name: string;
    description: string;
    completed: boolean;
    day: string;
    isOverdue: boolean;
}

function HomeTaskCard({ task, today, completing, onToggle }: {
    task: TodayTask;
    today: string;
    completing: number | null;
    onToggle: (task: TodayTask) => void;
}) {
    const done = task.completed;
    const isPastDay = !!task.day && task.day < today;
    // Lock completed tasks from past days — can't uncheck yesterday's done work.
    const locked = isPastDay && done;
    const isCompleting = completing === task.assignmentId && !done;
    const isUncompleting = completing === task.assignmentId && done;
    const btnScale = useRef(new Animated.Value(1)).current;
    const showDone = done || isCompleting;
    const showOverdue = task.isOverdue && !done;

    const handlePress = () => {
        if (locked) return;
        if (!done) {
            Animated.sequence([
                Animated.spring(btnScale, { toValue: 1.4, useNativeDriver: true, speed: 60, bounciness: 0 }),
                Animated.spring(btnScale, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 12 }),
            ]).start();
        }
        onToggle(task);
    };

    return (
        <View style={[styles.taskCard, showOverdue && styles.taskCardOverdue]}>
            <View style={[styles.taskIcon, showDone && styles.taskIconDone]}>
                <Ionicons name="construct-outline" size={18} color={showDone ? Colors.tabIconDefault : Colors.tint_dark} />
            </View>
            <View style={styles.taskInfo}>
                <Text style={[styles.taskName, showDone && styles.taskNameDone]}>{task.name}</Text>
                {!!task.description && (
                    <Text style={styles.taskDesc} numberOfLines={1}>{task.description}</Text>
                )}
                {showOverdue && <Text style={styles.overdueLabel}>Overdue</Text>}
            </View>
            <TouchableOpacity onPress={handlePress} disabled={locked || completing === task.assignmentId} activeOpacity={locked ? 1 : 0.8}>
                <Animated.View style={[
                    showDone ? styles.completeBtnDone : showOverdue ? styles.completeBtnOverdue : styles.completeBtn,
                    locked && styles.completeBtnLocked,
                    { transform: [{ scale: btnScale }] },
                ]}>
                    {isUncompleting
                        ? <ActivityIndicator size="small" color={Colors.success} />
                        : showDone
                        ? <Ionicons name="checkmark-sharp" size={22} color={locked ? Colors.tabIconDefault : Colors.success} />
                        : null}
                </Animated.View>
            </TouchableOpacity>
        </View>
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
            let assignments = chores.length > 0
                ? await choreApi.getSchedule(focusedHousehold.id, week, token).catch(() => [])
                : [];
            if (chores.length > 0 && assignments.length === 0) {
                try {
                    assignments = await choreApi.generateSchedule(focusedHousehold.id, week, token);
                } catch { }
            }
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
    }, [focusedHousehold]);

    useEffect(() => { load(); }, [load]);

    const handleToggle = async (task: TodayTask) => {
        if (!focusedHousehold || completing !== null) return;
        const token = await AsyncStorage.getItem('token');
        if (!token) return;
        setCompleting(task.assignmentId);
        try {
            if (task.completed) {
                await choreApi.uncompleteAssignment(focusedHousehold.id, task.assignmentId, token);
            } else {
                await choreApi.completeAssignment(focusedHousehold.id, task.assignmentId, token);
            }
            await load();
        } catch { } finally {
            setCompleting(null);
        }
    };

    const done = todayTasks.filter(t => t.completed).length;
    const total = todayTasks.length;
    const allDone = total > 0 && done === total;
    const progress = total > 0 ? done / total : 0;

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
            </View>

            {/* Today's Tasks card */}
            <View style={styles.card}>
                <View style={styles.cardHeader}>
                    <Text style={styles.cardTitle}>Today's Tasks</Text>
                    {!loading && total > 0 && (
                        <Text style={[styles.cardCount, allDone && styles.cardCountDone]}>
                            {done}/{total} done
                        </Text>
                    )}
                </View>

                {!loading && total > 0 && (
                    <View style={styles.progressBar}>
                        <View style={[
                            styles.progressFill,
                            { width: `${progress * 100}%` as any },
                            allDone && styles.progressFillDone,
                        ]} />
                    </View>
                )}

                {loading ? (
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
                        {todayTasks.map(task => (
                            <HomeTaskCard key={task.assignmentId} task={task} today={getToday()} completing={completing} onToggle={handleToggle} />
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
    card: {
        backgroundColor: Colors.background,
        borderRadius: 18,
        padding: 20,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.06,
        shadowRadius: 8,
        elevation: 3,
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
    completeBtnLocked: {
        backgroundColor: Colors.background_dark,
        opacity: 0.6,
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
});
