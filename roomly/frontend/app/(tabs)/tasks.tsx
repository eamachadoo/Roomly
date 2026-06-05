import React, { useCallback, useRef, useState } from 'react';
import {
    Animated, View, Text, StyleSheet, ActivityIndicator,
    TouchableOpacity, Modal, Image,
} from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { useFocusEffect } from 'expo-router';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Colors, Fonts } from '../../src/constants/theme';
import { choreApi, Chore } from '../../src/api/chore';
import { getChoreImage, DEFAULT_CHORE_ICON } from '../../src/constants/choreIcons';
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

function getWeekStart(): string {
    const now = new Date();
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const day = d.getDay() || 7;
    d.setDate(d.getDate() - day + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getDayLabel(day: string, today: string): string {
    if (!day) return 'This Week';
    const weekday = new Date(day + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'long' });
    if (day === today) return `Today (${weekday})`;
    const todayMs = new Date(today + 'T00:00:00').getTime();
    const diff = Math.round((new Date(day + 'T00:00:00').getTime() - todayMs) / 86400000);
    if (diff === 1) return `Tomorrow (${weekday})`;
    return weekday;
}

function getShortDay(day: string): string {
    if (!day) return '';
    return new Date(day + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short' });
}

interface TaskItem {
    assignmentId: number;
    choreId: number;
    name: string;
    description: string;
    completed: boolean;
    day: string;
    icon: string;
}

interface MemberTaskGroup {
    member: HouseholdMember;
    tasks: { name: string; completed: boolean; day: string }[];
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

function TaskCard({ task, completing, onToggle, disabled = false, overdue = false }: {
    task: TaskItem;
    completing: number | null;
    onToggle: (task: TaskItem) => void;
    disabled?: boolean;
    overdue?: boolean;
}) {
    const done = task.completed;
    const isCompleting = completing === task.assignmentId && !done;
    const isUncompleting = completing === task.assignmentId && done;
    const btnScale = useRef(new Animated.Value(1)).current;

    const handlePress = () => {
        if (!done) {
            Animated.sequence([
                Animated.spring(btnScale, { toValue: 1.4, useNativeDriver: true, speed: 60, bounciness: 0 }),
                Animated.spring(btnScale, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 12 }),
            ]).start();
        }
        onToggle(task);
    };

    const showDone = done || isCompleting;
    const showOverdue = overdue && !done;

    return (
        <View style={[styles.taskCard, showOverdue && styles.taskCardOverdue]}>
            <View style={[styles.taskIcon, showDone && styles.taskIconDone]}>
                <Image source={getChoreImage(task.icon)} style={{ width: 20, height: 20, tintColor: showDone ? Colors.tabIconDefault : Colors.tint_dark }} />
            </View>
            <View style={styles.taskInfo}>
                <Text style={[styles.taskName, showDone && styles.taskNameDone]}>{task.name}</Text>
                {!!task.description && (
                    <Text style={styles.taskDesc} numberOfLines={1}>{task.description}</Text>
                )}
                {showOverdue && (
                    <Text style={styles.overdueLabel}>Overdue</Text>
                )}
            </View>
            {!disabled && (
                <TouchableOpacity onPress={handlePress} disabled={completing === task.assignmentId} activeOpacity={0.8}>
                    <Animated.View style={[
                        showDone ? styles.completeBtnDone : showOverdue ? styles.completeBtnOverdue : styles.completeBtn,
                        { transform: [{ scale: btnScale }] },
                    ]}>
                        {isUncompleting
                            ? <ActivityIndicator size="small" color={Colors.success} />
                            : showDone
                            ? <Ionicons name="checkmark-sharp" size={22} color={Colors.success} />
                            : null}
                    </Animated.View>
                </TouchableOpacity>
            )}
        </View>
    );
}

// ─── main screen ─────────────────────────────────────────────────────────────

type Filter = 'today' | 'weekly';

export default function TasksScreen() {
    const { focusedHousehold } = useHousehold();
    const tabBarHeight = useBottomTabBarHeight();
    const [filter, setFilter] = useState<Filter>('today');
    const [tasks, setTasks] = useState<TaskItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [completing, setCompleting] = useState<number | null>(null);
    const [memberGroups, setMemberGroups] = useState<MemberTaskGroup[]>([]);
    const [expandedMembers, setExpandedMembers] = useState<Set<number>>(new Set());
    const [householdAccessDate, setHouseholdAccessDate] = useState<string>(getWeekStart());
    const [feedback, setFeedback] = useState<{
        visible: boolean;
        choreId: number;
        assignmentId: number;
        rating: -1 | 1 | null;
        duration: number; // minutes, 0 = skipped
        submitting: boolean;
    }>({ visible: false, choreId: 0, assignmentId: 0, rating: null, duration: 0, submitting: false });

    const load = useCallback(async () => {
        const token = await AsyncStorage.getItem('token');
        const userRaw = await AsyncStorage.getItem('user');
        if (!token || !focusedHousehold) return;

        const userId = userRaw ? JSON.parse(userRaw).id : null;
        const storedAccessDate = await AsyncStorage.getItem(`household_access_date_${focusedHousehold.id}`);
        setHouseholdAccessDate(storedAccessDate ?? getWeekStart());
        setLoadError(null);

        try {
            const week = getCurrentWeek();
            const chores = await choreApi.getHouseholdChores(focusedHousehold.id, token);

            let assignments: import('../../src/api/chore').ChoreAssignment[] = chores.length > 0
                ? await choreApi.getSchedule(focusedHousehold.id, week, token).catch(() => [])
                : [];

            if (chores.length > 0 && assignments.length === 0) {
                assignments = await choreApi.generateSchedule(focusedHousehold.id, week, token).catch(() => []);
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
                            icon: chore.icon || DEFAULT_CHORE_ICON,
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
                            return chore ? { name: chore.name, completed: a.completed, day: a.day ?? '' } : null;
                        })
                        .filter((t): t is { name: string; completed: boolean; day: string } => t !== null)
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

    useFocusEffect(useCallback(() => { load(); }, [load]));

    const handleToggle = async (task: TaskItem) => {
        if (completing !== null) return;
        const token = await AsyncStorage.getItem('token');
        if (!token || !focusedHousehold) return;
        // Block all interaction with days before the household access date
        if (!!task.day && task.day < householdAccessDate) return;
        setCompleting(task.assignmentId);
        try {
            if (task.completed) {
                await choreApi.uncompleteAssignment(focusedHousehold.id, task.assignmentId, token);
            } else {
                await choreApi.completeAssignment(focusedHousehold.id, task.assignmentId, token);
                await new Promise(r => setTimeout(r, 500));
                const feedbackKey = `feedback_shown_${task.assignmentId}`;
                const alreadyShown = await AsyncStorage.getItem(feedbackKey);
                if (!alreadyShown) {
                    setFeedback({ visible: true, choreId: task.choreId, assignmentId: task.assignmentId, rating: null, duration: 0, submitting: false });
                }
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

    const handleFeedbackSkip = async () => {
        await AsyncStorage.setItem(`feedback_shown_${feedback.assignmentId}`, '1');
        setFeedback(f => ({ ...f, visible: false }));
    };

    const handleFeedbackSubmit = async () => {
        if (!feedback.rating || !focusedHousehold) {
            setFeedback(f => ({ ...f, visible: false }));
            return;
        }
        const token = await AsyncStorage.getItem('token');
        if (!token) { setFeedback(f => ({ ...f, visible: false })); return; }
        setFeedback(f => ({ ...f, submitting: true }));
        try {
            await choreApi.submitFeedback(focusedHousehold.id, feedback.choreId, feedback.rating, feedback.duration, token);
        } catch {}
        await AsyncStorage.setItem(`feedback_shown_${feedback.assignmentId}`, '1');
        setFeedback(f => ({ ...f, visible: false, submitting: false }));
    };

    const today = getToday();
    const overdueTasks = tasks.filter(t => !!t.day && t.day < today && t.day >= householdAccessDate && !t.completed);
    const completedOverdueTasks = tasks.filter(t => !!t.day && t.day < today && t.day >= householdAccessDate && t.completed);
    const visibleTasks = filter === 'today'
        ? tasks.filter(t => !t.day || t.day === today)
        : tasks;
    const incompleteTasks = visibleTasks.filter(t => !t.completed);
    const completedTasks = visibleTasks.filter(t => t.completed);

    const sortedDays = [...new Set(visibleTasks.map(t => t.day))]
        .sort((a, b) => {
            if (!a) return 1;
            if (!b) return -1;
            // Days before the household access date are shown last
            const aBeforeAccess = a < householdAccessDate;
            const bBeforeAccess = b < householdAccessDate;
            if (aBeforeAccess !== bBeforeAccess) return aBeforeAccess ? 1 : -1;
            return a.localeCompare(b);
        });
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
                    contentContainerStyle={[styles.content, { paddingBottom: tabBarHeight + 16 }]}
                    overScrollMode="never"
                >

                    {/* ── My Tasks container ── */}
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>My Tasks</Text>

                        {tasks.length === 0 && filter === 'weekly' ? (
                            <View style={styles.emptyState}>
                                <Ionicons name="checkmark-done-outline" size={36} color={Colors.background_dark} />
                                <Text style={styles.emptyText}>No tasks this week</Text>
                            </View>
                        ) : filter === 'weekly' ? (
                            sortedDays.map(day => {
                                const dayTasks = tasksByDay[day];
                                const dayIncomplete = dayTasks.filter(t => !t.completed);
                                const dayCompleted = dayTasks.filter(t => t.completed);
                                const isBeforeAccess = !!day && day < householdAccessDate;
                                const isPast = !!day && day < today && day >= householdAccessDate;
                                const isFuture = !!day && day > today;
                                return (
                                    <View key={day || 'unscheduled'} style={styles.dayGroup}>
                                        <Text style={[styles.dayLabel, isPast && styles.dayLabelPast]}>{getDayLabel(day, today)}</Text>
                                        {dayIncomplete.map(task => (
                                            <TaskCard key={task.assignmentId} task={task} completing={completing} onToggle={handleToggle} disabled={isFuture || isBeforeAccess} overdue={isPast} />
                                        ))}
                                        {dayCompleted.length > 0 && (
                                            <>
                                                <View style={styles.separator}>
                                                    <View style={styles.separatorLine} />
                                                    <Text style={styles.separatorText}>Completed</Text>
                                                    <View style={styles.separatorLine} />
                                                </View>
                                                {dayCompleted.map(task => (
                                                    <TaskCard key={task.assignmentId} task={task} completing={completing} onToggle={handleToggle} disabled={isFuture || isBeforeAccess} overdue={false} />
                                                ))}
                                            </>
                                        )}
                                    </View>
                                );
                            })
                        ) : visibleTasks.length === 0 && overdueTasks.length === 0 && completedOverdueTasks.length === 0 ? (
                            <View style={styles.emptyState}>
                                <Ionicons name="leaf-outline" size={36} color={Colors.background_dark} />
                                <Text style={styles.emptyText}>Nothing on your plate today.</Text>
                                <Text style={styles.emptySubText}>A rare gift — enjoy the free time!</Text>
                            </View>
                        ) : (
                            <>
                                {overdueTasks.length > 0 && (
                                    <>
                                        <View style={styles.separator}>
                                            <View style={[styles.separatorLine, styles.separatorLineOverdue]} />
                                            <Text style={[styles.separatorText, styles.separatorTextOverdue]}>Overdue</Text>
                                            <View style={[styles.separatorLine, styles.separatorLineOverdue]} />
                                        </View>
                                        {overdueTasks.map(task => (
                                            <TaskCard key={task.assignmentId} task={task} completing={completing} onToggle={handleToggle} overdue />
                                        ))}
                                    </>
                                )}
                                {overdueTasks.length > 0 && incompleteTasks.length > 0 && (
                                    <View style={styles.separator}>
                                        <View style={styles.separatorLine} />
                                        <Text style={styles.separatorText}>Today</Text>
                                        <View style={styles.separatorLine} />
                                    </View>
                                )}
                                {incompleteTasks.map(task => (
                                    <TaskCard key={task.assignmentId} task={task} completing={completing} onToggle={handleToggle} />
                                ))}
                                {(completedOverdueTasks.length > 0 || completedTasks.length > 0) && (
                                    <>
                                        <View style={styles.separator}>
                                            <View style={styles.separatorLine} />
                                            <Text style={styles.separatorText}>Completed</Text>
                                            <View style={styles.separatorLine} />
                                        </View>
                                        {[...completedOverdueTasks, ...completedTasks].map(task => (
                                            <TaskCard key={task.assignmentId} task={task} completing={completing} onToggle={handleToggle} />
                                        ))}
                                    </>
                                )}
                                {incompleteTasks.length === 0 && overdueTasks.length === 0 && (
                                    <View style={styles.cozyCelebration}>
                                        <Ionicons name="checkmark-done-circle-outline" size={34} color={Colors.success} />
                                        <Text style={styles.cozyTitle}>
                                            {completedOverdueTasks.length > 0 && completedTasks.length === 0
                                                ? 'You showed up today!'
                                                : 'All done for today!'}
                                        </Text>
                                        <Text style={styles.cozyText}>
                                            {completedOverdueTasks.length > 0 && completedTasks.length === 0
                                                ? 'Nothing was scheduled, but you tackled the backlog anyway.'
                                                : 'Time to put your feet up. Well earned.'}
                                        </Text>
                                    </View>
                                )}
                            </>
                        )}
                    </View>

                    {/* ── Housemates' Tasks ── */}
                    {memberGroups.length > 0 && (
                        <View style={[styles.section, { marginTop: 12 }]}>
                            <Text style={styles.sectionTitle}>Housemates</Text>
                            {memberGroups.map(({ member, tasks: allMTasks }) => {
                                const mTasks = filter === 'today'
                                    ? allMTasks.filter(t => !t.day || t.day === today || (!!t.day && t.day < today && t.day >= householdAccessDate && !t.completed))
                                    : allMTasks;
                                const doneCount = mTasks.filter(t => t.completed).length;
                                const total = mTasks.length;
                                const progress = total > 0 ? doneCount / total : 0;
                                const color = avatarColor(member.id);
                                const barColor = total > 0 && doneCount === total ? Colors.success : color;
                                const isExpanded = expandedMembers.has(member.id);
                                // Collapsed: overdue days (past + incomplete) + first 2 upcoming days
                                // In today mode mTasks has no future days so hiddenDays=0 and no expand button appears
                                const allTaskDays = [...new Set(mTasks.map(t => t.day))].sort();
                                const overdueDaySet = new Set(
                                    allTaskDays.filter(d =>
                                        !!d && d < today && d >= householdAccessDate &&
                                        mTasks.some(t => t.day === d && !t.completed)
                                    )
                                );
                                const nonOverdueDays = allTaskDays.filter(d => !d || d >= today);
                                const collapsedDaySet = new Set([...overdueDaySet, ...nonOverdueDays.slice(0, 2)]);
                                const hiddenDays = allTaskDays.filter(d => !collapsedDaySet.has(d)).length;
                                const collapsedMTasks = isExpanded ? mTasks : mTasks.filter(t => collapsedDaySet.has(t.day));
                                const toggleExpand = () => setExpandedMembers(prev => {
                                    const next = new Set(prev);
                                    if (next.has(member.id)) {
                                        next.delete(member.id);
                                    } else {
                                        next.add(member.id);
                                    }
                                    return next;
                                });
                                return (
                                    <View key={member.id} style={styles.mateCard}>
                                        {/* Header row */}
                                        <View style={styles.mateHeader}>
                                            <MemberAvatar member={member} />
                                            <View style={{ flex: 1 }}>
                                                <View style={styles.mateHeaderRow}>
                                                    <Text style={styles.mateName}>{member.name || member.email}</Text>
                                                    {total > 0 && (
                                                        <Text style={[styles.mateProgress, { color: barColor }]}>
                                                            {doneCount}/{total}
                                                        </Text>
                                                    )}
                                                </View>
                                                {total > 0 && (
                                                    <View style={styles.mateProgressBar}>
                                                        <View style={[styles.mateProgressFill, { width: `${progress * 100}%` as any, backgroundColor: barColor }]} />
                                                    </View>
                                                )}
                                            </View>
                                        </View>
                                        {/* Task rows grouped by day */}
                                        {mTasks.length === 0 ? (
                                            <Text style={styles.mateEmpty}>{filter === 'today' ? 'No tasks today' : 'No tasks this week'}</Text>
                                        ) : (() => {
                                            const days = [...new Set(collapsedMTasks.map(t => t.day))].sort((a, b) => {
                                                if (!a) return 1;
                                                if (!b) return -1;
                                                const aBeforeAccess = a < householdAccessDate;
                                                const bBeforeAccess = b < householdAccessDate;
                                                if (aBeforeAccess !== bBeforeAccess) return aBeforeAccess ? 1 : -1;
                                                return a.localeCompare(b);
                                            });
                                            return (
                                                <View style={styles.mateTaskList}>
                                                    {days.map(day => {
                                                        const isPastDay = !!day && day < today && day >= householdAccessDate;
                                                        return (
                                                        <View key={day || 'unscheduled'}>
                                                            <Text style={[styles.mateDaySeparator, isPastDay && styles.mateDaySeparatorOverdue]}>
                                                                {day ? getShortDay(day) : 'Unscheduled'}
                                                            </Text>
                                                            {collapsedMTasks.filter(t => t.day === day).map((t, i) => {
                                                                const isOverdue = !!t.day && t.day < today && t.day >= householdAccessDate && !t.completed;
                                                                return (
                                                                    <View key={i} style={[styles.mateTaskRow, isOverdue && styles.mateTaskRowOverdue]}>
                                                                        <View style={[styles.mateCheckCircle, t.completed && { backgroundColor: color, borderColor: color }, isOverdue && styles.mateCheckCircleOverdue]}>
                                                                            {t.completed && <Ionicons name="checkmark" size={11} color="#fff" />}
                                                                        </View>
                                                                        <Text
                                                                            style={[styles.mateTask, t.completed && styles.mateTaskDone]}
                                                                            numberOfLines={1}
                                                                        >
                                                                            {t.name}
                                                                        </Text>
                                                                    </View>
                                                                );
                                                            })}
                                                        </View>
                                                        );
                                                    })}
                                                    {/* Expand / collapse */}
                                                    {(hiddenDays > 0 || isExpanded) && (
                                                        <TouchableOpacity style={styles.mateExpandBtn} onPress={toggleExpand} activeOpacity={0.7}>
                                                            <Text style={styles.mateExpandText}>
                                                                {isExpanded ? 'Show less' : `+${hiddenDays} more ${hiddenDays === 1 ? 'day' : 'days'}`}
                                                            </Text>
                                                            <Ionicons
                                                                name={isExpanded ? 'chevron-up' : 'chevron-down'}
                                                                size={14}
                                                                color={Colors.tabIconDefault}
                                                            />
                                                        </TouchableOpacity>
                                                    )}
                                                </View>
                                            );
                                        })()}
                                    </View>
                                );
                            })}
                        </View>
                    )}

                </ScrollView>
            )}

            {/* ── Feedback modal ── */}
            <Modal visible={feedback.visible} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setFeedback(f => ({ ...f, visible: false }))}>
                <View style={styles.feedbackOverlay}>
                    <View style={styles.feedbackCard}>
                        <Text style={styles.feedbackTitle}>How was that?</Text>

                        {/* Thumbs */}
                        <View style={styles.feedbackThumbsRow}>
                            <TouchableOpacity
                                style={[styles.thumbBtn, feedback.rating === 1 && styles.thumbBtnActive]}
                                onPress={() => setFeedback(f => ({ ...f, rating: 1 }))}
                                activeOpacity={0.8}
                            >
                                <Ionicons name={feedback.rating === 1 ? 'happy' : 'happy-outline'} size={32} color={feedback.rating === 1 ? Colors.background_light : Colors.success} />
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.thumbBtn, styles.thumbBtnDown, feedback.rating === -1 && styles.thumbBtnDownActive]}
                                onPress={() => setFeedback(f => ({ ...f, rating: -1 }))}
                                activeOpacity={0.8}
                            >
                                <Ionicons name={feedback.rating === -1 ? 'sad' : 'sad-outline'} size={32} color={feedback.rating === -1 ? Colors.background_light : Colors.error} />
                            </TouchableOpacity>
                        </View>

                        {/* Duration picker */}
                        <Text style={styles.feedbackLabel}>How long did it take?</Text>
                        <View style={styles.durationRow}>
                            {[5, 10, 15, 20, 30, 45, 60, 90].map(min => (
                                <TouchableOpacity
                                    key={min}
                                    style={[styles.durationPill, feedback.duration === min && styles.durationPillActive]}
                                    onPress={() => setFeedback(f => ({ ...f, duration: f.duration === min ? 0 : min }))}
                                    activeOpacity={0.7}
                                >
                                    <Text style={[styles.durationPillText, feedback.duration === min && styles.durationPillTextActive]}>
                                        {min < 60 ? `${min}m` : min === 60 ? '1h' : '1h+'}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        {/* Actions */}
                        <View style={styles.feedbackActions}>
                            <TouchableOpacity style={styles.feedbackSkip} onPress={handleFeedbackSkip} activeOpacity={0.7}>
                                <Text style={styles.feedbackSkipText}>Skip</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.feedbackConfirm, !feedback.rating && styles.feedbackConfirmDisabled]}
                                onPress={handleFeedbackSubmit}
                                activeOpacity={0.8}
                                disabled={!feedback.rating || feedback.submitting}
                            >
                                {feedback.submitting
                                    ? <ActivityIndicator size="small" color={Colors.background_light} />
                                    : <Text style={styles.feedbackConfirmText}>Done</Text>
                                }
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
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
    emptyState: {
        alignItems: 'center',
        paddingVertical: 32,
        gap: 8,
    },
    emptyText: {
        fontSize: 14,
        fontWeight: '600',
        color: Colors.tabIconDefault,
        textAlign: 'center',
    },
    emptySubText: {
        fontSize: 13,
        color: Colors.tabIconDefault,
        textAlign: 'center',
        opacity: 0.75,
    },
    cozyCelebration: {
        alignItems: 'center',
        paddingVertical: 20,
        gap: 6,
    },
    cozyTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: Colors.success,
        textAlign: 'center',
    },
    cozyText: {
        fontSize: 13,
        color: Colors.tabIconDefault,
        textAlign: 'center',
        opacity: 0.75,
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
    taskCardOverdue: {
        borderLeftWidth: 3,
        borderLeftColor: '#e8954a',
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
    completeBtnOverdue: {
        width: 32,
        height: 32,
        borderRadius: 16,
        borderWidth: 2,
        borderColor: '#e8954a',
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
    dayLabelPast: {
        color: '#e8954a',
    },
    overdueLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: '#e8954a',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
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
    separatorLineOverdue: {
        backgroundColor: '#e8954a',
        opacity: 0.5,
    },
    separatorTextOverdue: {
        color: '#e8954a',
    },
    mateCard: {
        backgroundColor: Colors.background_light,
        borderRadius: 12,
        padding: 12,
        gap: 10,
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
    },
    mateHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 5,
    },
    avatar: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    avatarText: {
        fontSize: 15,
        fontWeight: '700',
        color: '#fff',
    },
    mateName: {
        fontSize: 14,
        fontWeight: '700',
        color: Colors.text,
        flexShrink: 1,
    },
    mateProgress: {
        fontSize: 12,
        fontWeight: '700',
    },
    mateProgressBar: {
        height: 4,
        borderRadius: 2,
        backgroundColor: Colors.background_dark,
        overflow: 'hidden',
    },
    mateProgressFill: {
        height: 4,
        borderRadius: 2,
    },
    mateTaskList: {
        gap: 6,
    },
    mateTaskRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: Colors.background,
        borderRadius: 10,
        paddingVertical: 9,
        paddingHorizontal: 10,
        marginBottom: 2,
    },
    mateCheckCircle: {
        width: 20,
        height: 20,
        borderRadius: 10,
        borderWidth: 1.5,
        borderColor: Colors.background_dark,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    mateTask: {
        fontSize: 13,
        fontWeight: '500',
        color: Colors.text,
        flex: 1,
    },
    mateExpandBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        paddingVertical: 6,
        marginTop: 2,
    },
    mateExpandText: {
        fontSize: 12,
        fontWeight: '600',
        color: Colors.tabIconDefault,
    },
    mateDaySeparator: {
        fontSize: 11,
        fontWeight: '700',
        color: Colors.tabIconDefault,
        textTransform: 'uppercase',
        letterSpacing: 0.8,
        marginTop: 6,
        marginBottom: 4,
        marginLeft: 2,
    },
    mateDaySeparatorOverdue: {
        color: '#e8954a',
    },
    mateTaskRowOverdue: {
        borderLeftWidth: 2,
        borderLeftColor: '#e8954a',
    },
    mateCheckCircleOverdue: {
        borderColor: '#e8954a',
    },
    mateTaskDone: {
        color: Colors.tabIconDefault,
        textDecorationLine: 'line-through',
        opacity: 0.6,
    },
    mateEmpty: {
        fontSize: 12,
        color: Colors.tabIconDefault,
        fontStyle: 'italic',
        paddingLeft: 46,
    },
    // Feedback modal
    feedbackOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.45)',
        justifyContent: 'center',
        padding: 28,
    },
    feedbackCard: {
        backgroundColor: Colors.background_light,
        borderRadius: 20,
        padding: 24,
        gap: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 12,
        elevation: 8,
    },
    feedbackTitle: {
        fontFamily: Fonts.sifonn,
        fontSize: 18,
        color: Colors.text,
        textAlign: 'center',
    },
    feedbackThumbsRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 20,
    },
    thumbBtn: {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: Colors.background,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: Colors.success,
    },
    thumbBtnDown: {
        borderColor: Colors.error,
    },
    thumbBtnActive: {
        backgroundColor: Colors.success,
        borderColor: Colors.success,
    },
    thumbBtnDownActive: {
        backgroundColor: Colors.error,
        borderColor: Colors.error,
    },
    feedbackLabel: {
        fontSize: 13,
        fontWeight: '600',
        color: Colors.tabIconDefault,
        textAlign: 'center',
        textTransform: 'uppercase',
        letterSpacing: 0.6,
    },
    durationRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        justifyContent: 'center',
    },
    durationPill: {
        width: 56,
        paddingVertical: 7,
        borderRadius: 10,
        backgroundColor: Colors.background,
        borderWidth: 1.5,
        borderColor: 'transparent',
        alignItems: 'center',
    },
    durationPillActive: {
        backgroundColor: Colors.tint_dark,
        borderColor: Colors.tint_dark,
    },
    durationPillText: {
        fontSize: 13,
        fontWeight: '600',
        color: Colors.tabIconDefault,
    },
    durationPillTextActive: {
        color: Colors.background_light,
    },
    feedbackActions: {
        flexDirection: 'row',
        gap: 12,
        marginTop: 4,
    },
    feedbackSkip: {
        flex: 1,
        paddingVertical: 12,
        borderRadius: 12,
        backgroundColor: Colors.background,
        alignItems: 'center',
    },
    feedbackSkipText: {
        fontSize: 14,
        fontWeight: '600',
        color: Colors.tabIconDefault,
    },
    feedbackConfirm: {
        flex: 2,
        paddingVertical: 12,
        borderRadius: 12,
        backgroundColor: Colors.tint_dark,
        alignItems: 'center',
    },
    feedbackConfirmDisabled: {
        opacity: 0.4,
    },
    feedbackConfirmText: {
        fontSize: 14,
        fontWeight: '700',
        color: Colors.background_light,
    },
});
