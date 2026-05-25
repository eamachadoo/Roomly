import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    Animated, View, Text, ScrollView, StyleSheet, ActivityIndicator,
    TouchableOpacity, Pressable,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Colors, Fonts } from '../../src/constants/theme';
import { choreApi, Chore } from '../../src/api/chore';
import { householdApi, HouseholdMember } from '../../src/api/household';
import { useHousehold } from '../../src/context/HouseholdContext';

// ─── helpers ─────────────────────────────────────────────────────────────────

function getCurrentWeek(): string {
    const now = new Date();
    const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    const day = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - day);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
    return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

function getToday(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getDayLabel(day: string, today: string): string {
    if (!day) return 'This Week';
    if (day === today) return 'Today';
    const todayMs = new Date(today + 'T00:00:00').getTime();
    const diff = Math.round((new Date(day + 'T00:00:00').getTime() - todayMs) / 86400000);
    if (diff === 1) return 'Tomorrow';
    return new Date(day + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'long' });
}

interface TaskItem {
    assignmentId: number;
    choreId: number;
    name: string;
    description: string;
    completed: boolean;
    day: string;
}

interface MemberTaskGroup {
    member: HouseholdMember;
    tasks: { name: string; completed: boolean }[];
}

const AVATAR_COLORS = ['#3ec7b9', '#008080', '#d2b48c', '#83d593', '#5a4343', '#7c9408'];
function avatarColor(id: number) {
    return AVATAR_COLORS[id % AVATAR_COLORS.length];
}

function MemberAvatar({ member }: { member: HouseholdMember }) {
    const initial = (member.name || member.email || '?')[0].toUpperCase();
    return (
        <View style={[styles.avatar, { backgroundColor: avatarColor(member.id) }]}>
            <Text style={styles.avatarText}>{initial}</Text>
        </View>
    );
}

function TaskCard({ task, completing, onToggle }: {
    task: TaskItem;
    completing: number | null;
    onToggle: (task: TaskItem) => void;
}) {
    const done = task.completed;
    const isCompleting = completing === task.assignmentId && !done;
    const isUncompleting = completing === task.assignmentId && done;
    const cardScale = useRef(new Animated.Value(1)).current;
    const btnScale = useRef(new Animated.Value(1)).current;

    const handlePress = () => {
        Animated.sequence([
            Animated.spring(cardScale, { toValue: 0.96, useNativeDriver: true, speed: 60, bounciness: 0 }),
            Animated.spring(cardScale, { toValue: 1, useNativeDriver: true, speed: 12, bounciness: 10 }),
        ]).start();
        if (!done) {
            Animated.sequence([
                Animated.spring(btnScale, { toValue: 1.4, useNativeDriver: true, speed: 60, bounciness: 0 }),
                Animated.spring(btnScale, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 12 }),
            ]).start();
        }
        onToggle(task);
    };

    const showDone = done || isCompleting;

    return (
        <Pressable onPress={handlePress} disabled={completing === task.assignmentId}>
            <Animated.View style={[styles.taskCard, { transform: [{ scale: cardScale }] }]}>
                <View style={[styles.taskIcon, showDone && styles.taskIconDone]}>
                    <Ionicons name="construct-outline" size={18} color={showDone ? Colors.tabIconDefault : Colors.tint_dark} />
                </View>
                <View style={styles.taskInfo}>
                    <Text style={[styles.taskName, showDone && styles.taskNameDone]}>{task.name}</Text>
                    {!!task.description && (
                        <Text style={styles.taskDesc} numberOfLines={1}>{task.description}</Text>
                    )}
                </View>
                <Animated.View style={[
                    showDone ? styles.completeBtnDone : styles.completeBtn,
                    { transform: [{ scale: btnScale }] },
                ]}>
                    {isUncompleting
                        ? <ActivityIndicator size="small" color={Colors.success} />
                        : showDone
                        ? <Ionicons name="checkmark-sharp" size={22} color={Colors.success} />
                        : null}
                </Animated.View>
            </Animated.View>
        </Pressable>
    );
}

// ─── main screen ─────────────────────────────────────────────────────────────

type Filter = 'today' | 'weekly';

export default function TasksScreen() {
    const { focusedHousehold } = useHousehold();
    const insets = useSafeAreaInsets();
    const [filter, setFilter] = useState<Filter>('today');
    const [tasks, setTasks] = useState<TaskItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [completing, setCompleting] = useState<number | null>(null);
    const [memberGroups, setMemberGroups] = useState<MemberTaskGroup[]>([]);

    const load = useCallback(async () => {
        const token = await AsyncStorage.getItem('token');
        const userRaw = await AsyncStorage.getItem('user');
        if (!token || !focusedHousehold) return;

        const userId = userRaw ? JSON.parse(userRaw).id : null;
        setLoadError(null);

        try {
            const week = getCurrentWeek();
            const chores = await choreApi.getHouseholdChores(focusedHousehold.id, token);

            // Always regenerate so the schedule stays balanced as members join.
            // The backend preserves completed tasks and only redistributes unfinished ones.
            let assignments: import('../../src/api/chore').ChoreAssignment[] = [];
            if (chores.length > 0) {
                try {
                    assignments = await choreApi.generateSchedule(focusedHousehold.id, week, token);
                } catch (genErr: any) {
                    console.warn('Schedule generation failed, falling back to stored schedule:', genErr.message);
                    assignments = await choreApi.getSchedule(focusedHousehold.id, week, token).catch(() => []);
                }
            }

            const choreMap = new Map<number, Chore>(chores.map(c => [c.id, c]));
            const myAssignments = assignments.filter(a => a.assigned_to_user_id === userId);

            setTasks(
                myAssignments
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
                        };
                    })
                    .filter((t): t is TaskItem => t !== null)
                    .sort((a, b) => Number(a.completed) - Number(b.completed)),
            );

            // Build housemate groups
            const household = await householdApi.getHousehold(focusedHousehold.id, token);
            const otherMembers = household.members.filter(m => m.id !== userId);
            setMemberGroups(
                otherMembers.map(member => ({
                    member,
                    tasks: assignments
                        .filter(a => a.assigned_to_user_id === member.id)
                        .map(a => {
                            const chore = choreMap.get(a.chore_id);
                            return chore ? { name: chore.name, completed: a.completed } : null;
                        })
                        .filter((t): t is { name: string; completed: boolean } => t !== null)
                        .sort((a, b) => Number(a.completed) - Number(b.completed)),
                })),
            );
        } catch (err: any) {
            console.error('Failed to load tasks:', err.message);
            setLoadError(err.message);
        } finally {
            setLoading(false);
        }
    }, [focusedHousehold]);

    useEffect(() => { load(); }, [load]);

    const handleToggle = async (task: TaskItem) => {
        const token = await AsyncStorage.getItem('token');
        if (!token || !focusedHousehold) return;
        setCompleting(task.assignmentId);
        try {
            if (task.completed) {
                await choreApi.uncompleteAssignment(focusedHousehold.id, task.assignmentId, token);
            } else {
                await choreApi.completeAssignment(focusedHousehold.id, task.assignmentId, token);
                await new Promise(r => setTimeout(r, 500));
            }
            setTasks(prev =>
                prev
                    .map(t => t.assignmentId === task.assignmentId ? { ...t, completed: !t.completed } : t)
                    .sort((a, b) => Number(a.completed) - Number(b.completed)),
            );
        } finally {
            setCompleting(null);
        }
    };

    const today = getToday();
    const visibleTasks = filter === 'today'
        ? tasks.filter(t => !t.day || t.day === today)
        : tasks;
    const incompleteTasks = visibleTasks.filter(t => !t.completed);
    const completedTasks = visibleTasks.filter(t => t.completed);

    const sortedDays = [...new Set(visibleTasks.map(t => t.day))]
        .sort((a, b) => !a ? 1 : !b ? -1 : a.localeCompare(b));
    const tasksByDay = sortedDays.reduce<Record<string, TaskItem[]>>((acc, day) => {
        acc[day] = visibleTasks.filter(t => t.day === day);
        return acc;
    }, {});

    // ── render ──
    return (
        <View style={styles.screen}>

            {/* ── Filter pills ── */}
            <View style={styles.filterRow}>
                <TouchableOpacity
                    style={[styles.filterBtn, filter === 'today' && styles.filterBtnActive]}
                    onPress={() => setFilter('today')}
                    activeOpacity={0.8}
                >
                    <Text style={[styles.filterText, filter === 'today' && styles.filterTextActive]}>
                        Today
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.filterBtn, filter === 'weekly' && styles.filterBtnActive]}
                    onPress={() => setFilter('weekly')}
                    activeOpacity={0.8}
                >
                    <Text style={[styles.filterText, filter === 'weekly' && styles.filterTextActive]}>
                        Weekly
                    </Text>
                </TouchableOpacity>
            </View>

            {loading ? (
                <View style={styles.centered}>
                    <ActivityIndicator size="large" color={Colors.tint_dark} />
                </View>
            ) : loadError ? (
                <View style={styles.centered}>
                    <Ionicons name="cloud-offline-outline" size={40} color={Colors.background_dark} />
                    <Text style={styles.errorText}>Could not load tasks</Text>
                    <Text style={styles.errorSub}>{loadError}</Text>
                </View>
            ) : (
                <ScrollView
                    style={styles.scroll}
                    contentContainerStyle={[styles.content, { paddingBottom: 55 + insets.bottom + 16 }]}
                    overScrollMode="never"
                >

                    {/* ── My Tasks container ── */}
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>My Tasks</Text>

                        {tasks.length === 0 ? (
                            <View style={styles.emptyState}>
                                <Ionicons name="checkmark-done-outline" size={36} color={Colors.background_dark} />
                                <Text style={styles.emptyText}>No tasks this week</Text>
                            </View>
                        ) : filter === 'weekly' ? (
                            sortedDays.map(day => {
                                const dayTasks = tasksByDay[day];
                                const dayIncomplete = dayTasks.filter(t => !t.completed);
                                const dayCompleted = dayTasks.filter(t => t.completed);
                                return (
                                    <View key={day || 'unscheduled'} style={styles.dayGroup}>
                                        <Text style={styles.dayLabel}>{getDayLabel(day, today)}</Text>
                                        {dayIncomplete.map(task => (
                                            <TaskCard key={task.assignmentId} task={task} completing={completing} onToggle={handleToggle} />
                                        ))}
                                        {dayCompleted.length > 0 && (
                                            <>
                                                <View style={styles.separator}>
                                                    <View style={styles.separatorLine} />
                                                    <Text style={styles.separatorText}>Completed</Text>
                                                    <View style={styles.separatorLine} />
                                                </View>
                                                {dayCompleted.map(task => (
                                                    <TaskCard key={task.assignmentId} task={task} completing={completing} onToggle={handleToggle} />
                                                ))}
                                            </>
                                        )}
                                    </View>
                                );
                            })
                        ) : (
                            <>
                                {incompleteTasks.map(task => (
                                    <TaskCard key={task.assignmentId} task={task} completing={completing} onToggle={handleToggle} />
                                ))}
                                {completedTasks.length > 0 && (
                                    <>
                                        <View style={styles.separator}>
                                            <View style={styles.separatorLine} />
                                            <Text style={styles.separatorText}>Completed</Text>
                                            <View style={styles.separatorLine} />
                                        </View>
                                        {completedTasks.map(task => (
                                            <TaskCard key={task.assignmentId} task={task} completing={completing} onToggle={handleToggle} />
                                        ))}
                                    </>
                                )}
                            </>
                        )}
                    </View>

                    {/* ── Housemates' Tasks ── */}
                    {memberGroups.length > 0 && (
                        <View style={[styles.section, { marginTop: 12 }]}>
                            <Text style={styles.sectionTitle}>Housemates&apos; Tasks</Text>
                            {memberGroups.map(({ member, tasks: mTasks }) => (
                                <View key={member.id} style={styles.mateCard}>
                                    <View style={styles.mateHeader}>
                                        <MemberAvatar member={member} />
                                        <Text style={styles.mateName}>{member.name || member.email}</Text>
                                    </View>
                                    {mTasks.length === 0 ? (
                                        <Text style={styles.mateEmpty}>No tasks assigned</Text>
                                    ) : (
                                        mTasks.map((t, i) => (
                                            <Text
                                                key={i}
                                                style={[styles.mateTask, t.completed && styles.mateTaskDone]}
                                                numberOfLines={1}
                                            >
                                                {t.name}
                                            </Text>
                                        ))
                                    )}
                                </View>
                            ))}
                        </View>
                    )}

                </ScrollView>
            )}
        </View>
    );
}

// ─── styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
    screen: {
        flex: 1,
        backgroundColor: Colors.background_light,
    },
    filterRow: {
        flexDirection: 'row',
        gap: 10,
        paddingHorizontal: 16,
        paddingTop: 16,
        paddingBottom: 8,
    },
    filterBtn: {
        flex: 1,
        paddingVertical: 10,
        borderRadius: 12,
        alignItems: 'center',
        backgroundColor: Colors.background,
        borderWidth: 1.5,
        borderColor: 'transparent',
    },
    filterBtnActive: {
        backgroundColor: Colors.tint_dark,
        borderColor: Colors.tint_dark,
    },
    filterText: {
        fontSize: 14,
        fontWeight: '600',
        color: Colors.tabIconDefault,
    },
    filterTextActive: {
        color: Colors.background_light,
    },
    centered: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    scroll: {
        flex: 1,
    },
    content: {
        padding: 16,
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
    emptyState: {
        alignItems: 'center',
        paddingVertical: 32,
        gap: 8,
    },
    emptyText: {
        fontSize: 14,
        color: Colors.tabIconDefault,
    },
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
    completeBtnDone: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: Colors.success_light,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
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
    errorText: {
        fontSize: 15,
        fontWeight: '600',
        color: Colors.text,
        marginTop: 12,
    },
    errorSub: {
        fontSize: 12,
        color: Colors.tabIconDefault,
        marginTop: 4,
        textAlign: 'center',
        paddingHorizontal: 24,
    },
    dayGroup: {
        gap: 10,
    },
    dayLabel: {
        fontSize: 12,
        fontWeight: '700',
        color: Colors.tint_dark,
        textTransform: 'uppercase',
        letterSpacing: 0.8,
        marginTop: 8,
        marginBottom: 6,
        marginLeft: 4,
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
    mateCard: {
        backgroundColor: Colors.background_light,
        borderRadius: 12,
        padding: 12,
        gap: 6,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 3,
        elevation: 1,
    },
    mateHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 4,
    },
    avatar: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    avatarText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#fff',
    },
    mateName: {
        fontSize: 14,
        fontWeight: '700',
        color: Colors.text,
    },
    mateTask: {
        fontSize: 13,
        color: Colors.text,
        paddingLeft: 42,
    },
    mateTaskDone: {
        color: Colors.tabIconDefault,
        textDecorationLine: 'line-through',
        opacity: 0.6,
    },
    mateEmpty: {
        fontSize: 12,
        color: Colors.tabIconDefault,
        paddingLeft: 42,
        fontStyle: 'italic',
    },
});
