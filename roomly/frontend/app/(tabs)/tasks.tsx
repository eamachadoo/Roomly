import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    View, Text, ScrollView, StyleSheet, ActivityIndicator,
    TouchableOpacity, LayoutAnimation, Platform, UIManager,
} from 'react-native';

if (Platform.OS === 'android') {
    UIManager.setLayoutAnimationEnabledExperimental?.(true);
}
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

interface TaskItem {
    assignmentId: number;
    choreId: number;
    name: string;
    description: string;
    difficulty: number;
    completed: boolean;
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

function DifficultyDots({ value }: { value: number }) {
    return (
        <View style={{ flexDirection: 'row', gap: 3 }}>
            {[1, 2, 3, 4, 5].map(d => (
                <View
                    key={d}
                    style={{
                        width: 6, height: 6, borderRadius: 3,
                        backgroundColor: d <= value ? Colors.tint_dark : Colors.background_dark,
                    }}
                />
            ))}
        </View>
    );
}

// ─── main screen ─────────────────────────────────────────────────────────────

type Filter = 'today' | 'weekly';

export default function TasksScreen() {
    const { focusedHousehold } = useHousehold();
    const [filter, setFilter] = useState<Filter>('today');
    const [tasks, setTasks] = useState<TaskItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [completing, setCompleting] = useState<number | null>(null);
    const [memberGroups, setMemberGroups] = useState<MemberTaskGroup[]>([]);
    const sortTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
                            difficulty: chore.difficulty,
                            completed: a.completed,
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
            }
            // Flip the flag immediately so the checkmark/strikethrough appears in place.
            setTasks(prev =>
                prev.map(t => t.assignmentId === task.assignmentId ? { ...t, completed: !t.completed } : t),
            );
            // Re-sort after a short delay so the card visibly settles before moving.
            if (sortTimerRef.current) clearTimeout(sortTimerRef.current);
            sortTimerRef.current = setTimeout(() => {
                LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                setTasks(prev => [...prev].sort((a, b) => Number(a.completed) - Number(b.completed)));
            }, 700);
        } finally {
            setCompleting(null);
        }
    };

    const incompleteTasks = tasks.filter(t => !t.completed);
    const completedTasks = tasks.filter(t => t.completed);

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
                <ScrollView contentContainerStyle={styles.content}>

                    {/* ── My Tasks container ── */}
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>My Tasks</Text>

                        {tasks.length === 0 ? (
                            <View style={styles.emptyState}>
                                <Ionicons name="checkmark-done-outline" size={36} color={Colors.background_dark} />
                                <Text style={styles.emptyText}>No tasks this week</Text>
                            </View>
                        ) : (
                            <>
                                {incompleteTasks.map((task: TaskItem) => (
                                    <View key={task.assignmentId} style={styles.taskCard}>
                                        <View style={styles.taskIcon}>
                                            <Ionicons name="construct-outline" size={18} color={Colors.tint_dark} />
                                        </View>
                                        <View style={styles.taskInfo}>
                                            <Text style={styles.taskName}>{task.name}</Text>
                                            {!!task.description && (
                                                <Text style={styles.taskDesc} numberOfLines={1}>
                                                    {task.description}
                                                </Text>
                                            )}
                                            <DifficultyDots value={task.difficulty} />
                                        </View>
                                        <TouchableOpacity
                                            style={styles.completeBtn}
                                            onPress={() => handleToggle(task)}
                                            disabled={completing === task.assignmentId}
                                            activeOpacity={0.7}
                                        >
                                            {completing === task.assignmentId
                                                ? <ActivityIndicator size="small" color={Colors.success_light} />
                                                : null}
                                        </TouchableOpacity>
                                    </View>
                                ))}

                                {completedTasks.length > 0 && (
                                    <>
                                        <View style={styles.separator}>
                                            <View style={styles.separatorLine} />
                                            <Text style={styles.separatorText}>Completed</Text>
                                            <View style={styles.separatorLine} />
                                        </View>
                                        {completedTasks.map((task: TaskItem) => (
                                            <View key={task.assignmentId} style={styles.taskCard}>
                                                <View style={[styles.taskIcon, styles.taskIconDone]}>
                                                    <Ionicons name="construct-outline" size={18} color={Colors.tabIconDefault} />
                                                </View>
                                                <View style={styles.taskInfo}>
                                                    <Text style={[styles.taskName, styles.taskNameDone]}>{task.name}</Text>
                                                    {!!task.description && (
                                                        <Text style={styles.taskDesc} numberOfLines={1}>
                                                            {task.description}
                                                        </Text>
                                                    )}
                                                    <DifficultyDots value={task.difficulty} />
                                                </View>
                                                <TouchableOpacity
                                                    style={styles.completeBtnDone}
                                                    onPress={() => handleToggle(task)}
                                                    disabled={completing === task.assignmentId}
                                                    activeOpacity={0.7}
                                                >
                                                    {completing === task.assignmentId
                                                        ? <ActivityIndicator size="small" color={Colors.success} />
                                                        : <Ionicons name="checkmark-sharp" size={22} color={Colors.success} />}
                                                </TouchableOpacity>
                                            </View>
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
    content: {
        padding: 16,
        paddingBottom: 32,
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
