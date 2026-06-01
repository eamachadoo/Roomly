import React, { useState } from 'react';
import {
    View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Colors, Fonts } from '../../src/constants/theme';
import { AuthStyles } from '../../src/styles/AuthStyles';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../../src/context/AuthContext';
import StepDots from '../../src/components/StepDots';
import { choreApi } from '../../src/api/chore';

const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAY_KEYS   = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const HOURS      = Array.from({ length: 17 }, (_, i) => i + 6); // 6 AM – 10 PM

type Schedule = Record<number, Record<number, boolean>>;

const formatHour = (h: number) => {
    if (h === 0)  return '12 AM';
    if (h < 12)   return `${h} AM`;
    if (h === 12) return '12 PM';
    return `${h - 12} PM`;
};

export default function PreferencesScheduleScreen() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { setAuthState } = useAuth();
    const [selectedDay, setSelectedDay] = useState(0);
    const [schedule, setSchedule]       = useState<Schedule>({});
    const [isLoading, setIsLoading]     = useState(false);

    const isFree = (day: number, hour: number) => schedule[day]?.[hour] ?? false;

    const toggleCell = (day: number, hour: number) => {
        setSchedule(prev => {
            const dayMap = { ...(prev[day] ?? {}) };
            dayMap[hour] = !dayMap[hour];
            return { ...prev, [day]: dayMap };
        });
    };

    const handleContinue = async () => {
        setIsLoading(true);
        try {
            const freeSlots: Record<string, number[]> = {};
            Object.entries(schedule).forEach(([dayIdx, hours]) => {
                const freeHours = Object.entries(hours)
                    .filter(([, v]) => v)
                    .map(([h]) => Number(h));
                if (freeHours.length > 0)
                    freeSlots[DAY_KEYS[Number(dayIdx)]] = freeHours;
            });
            await AsyncStorage.setItem('schedule_preferences', JSON.stringify(freeSlots));
            await AsyncStorage.setItem('preferences_done', 'true');

            const token = await AsyncStorage.getItem('token');
            if (token) {
                await choreApi.setMySchedule(freeSlots, token).catch(() => {});
            }

            setAuthState({ hasPreferences: true });
            router.replace('/(onboarding)/household-selector');
        } finally {
            setIsLoading(false);
        }
    };

    const handleSkip = async () => {
        await AsyncStorage.setItem('preferences_done', 'true');
        setAuthState({ hasPreferences: true });
        router.replace('/(onboarding)/household-selector');
    };

    return (
        <View style={styles.container}>
            <View style={[styles.topSection, { paddingTop: insets.top + 10 }]}>
                <TouchableOpacity style={styles.backButton} onPress={() => router.back()} activeOpacity={0.8}>
                    <Ionicons name="chevron-back" size={25} color={Colors.background_light} />
                </TouchableOpacity>
                <Text style={styles.title}>Weekly Schedule</Text>
            </View>

            <View style={styles.body}>
                <Text style={styles.intro}>
                    Select the times you are generally free during the week.
                </Text>

                {/* Google Calendar stub */}
                <TouchableOpacity style={styles.calendarStub} activeOpacity={0.85} disabled>
                    <View style={styles.gIcon}>
                        <Text style={[styles.gSegment, { color: '#4285F4' }]}>G</Text>
                        <View style={styles.gDots}>
                            <View style={[styles.gDot, { backgroundColor: '#EA4335' }]} />
                            <View style={[styles.gDot, { backgroundColor: '#FBBC05' }]} />
                            <View style={[styles.gDot, { backgroundColor: '#34A853' }]} />
                        </View>
                    </View>
                    <View style={styles.calendarStubText}>
                        <Text style={styles.calendarStubTitle}>Connect Google Calendar</Text>
                        <Text style={styles.calendarStubSub}>Auto-fill your free time slots</Text>
                    </View>
                    <View style={styles.soonBadge}>
                        <Text style={styles.soonBadgeText}>Soon</Text>
                    </View>
                </TouchableOpacity>

                {/* Day pills */}
                <View style={styles.dayRow}>
                    {DAY_LABELS.map((label, i) => (
                        <TouchableOpacity
                            key={i}
                            style={[styles.dayPill, selectedDay === i && styles.dayPillSelected]}
                            onPress={() => setSelectedDay(i)}
                            activeOpacity={0.7}
                        >
                            <Text style={[styles.dayPillText, selectedDay === i && styles.dayPillTextSelected]}>
                                {label}
                            </Text>
                        </TouchableOpacity>
                    ))}
                </View>

                {/* Hour grid */}
                <ScrollView
                    style={styles.grid}
                    contentContainerStyle={styles.gridContent}
                    showsVerticalScrollIndicator={false}
                >
                    {HOURS.map(hour => {
                        const free = isFree(selectedDay, hour);
                        return (
                            <View key={hour} style={styles.gridRow}>
                                <Text style={styles.hourLabel}>{formatHour(hour)}</Text>
                                <TouchableOpacity
                                    style={[styles.cell, free && styles.cellFree]}
                                    onPress={() => toggleCell(selectedDay, hour)}
                                    activeOpacity={0.7}
                                />
                            </View>
                        );
                    })}
                </ScrollView>

                <TouchableOpacity
                    style={[AuthStyles.loginButton, { marginTop: 16 }]}
                    onPress={handleContinue}
                    activeOpacity={0.8}
                    disabled={isLoading}
                >
                    {isLoading
                        ? <ActivityIndicator color="#fff" />
                        : <Text style={AuthStyles.loginButtonText}>All set!</Text>
                    }
                </TouchableOpacity>

                <View style={AuthStyles.createAccountContainer}>
                    <TouchableOpacity onPress={handleSkip}>
                        <Text style={AuthStyles.createAccountLink}>Skip for now</Text>
                    </TouchableOpacity>
                </View>
                <StepDots total={3} current={3} />
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: Colors.background_light,
    },
    topSection: {
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: Colors.tint_dark,
        padding: 10,
    },
    backButton: {
        position: 'absolute',
        left: 20,
        bottom: 13,
        zIndex: 10,
    },
    title: {
        fontSize: 25,
        color: Colors.background_light,
        fontFamily: Fonts.sifonn,
        textAlign: 'center',
    },
    body: {
        flex: 1,
        padding: 24,
        paddingTop: 20,
        paddingBottom: 32,
    },
    intro: {
        fontSize: 15,
        color: Colors.text,
        lineHeight: 23,
        marginBottom: 16,
    },
    calendarStub: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: '#ffffff',
        borderRadius: 8,
        paddingHorizontal: 16,
        paddingVertical: 11,
        marginBottom: 14,
        borderWidth: 1,
        borderColor: '#dadce0',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.08,
        shadowRadius: 3,
        elevation: 1,
        opacity: 0.8,
    },
    gIcon: {
        width: 32,
        height: 32,
        alignItems: 'center',
        justifyContent: 'center',
    },
    gSegment: {
        fontSize: 22,
        fontWeight: '700',
        lineHeight: 24,
    },
    gDots: {
        flexDirection: 'row',
        gap: 2,
        marginTop: 1,
    },
    gDot: {
        width: 5,
        height: 5,
        borderRadius: 3,
    },
    calendarStubText: {
        flex: 1,
        gap: 2,
    },
    calendarStubTitle: {
        fontSize: 14,
        fontWeight: '600',
        color: '#3c4043',
    },
    calendarStubSub: {
        fontSize: 12,
        color: '#5f6368',
    },
    soonBadge: {
        backgroundColor: '#e8f0fe',
        borderRadius: 6,
        paddingHorizontal: 8,
        paddingVertical: 3,
    },
    soonBadgeText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#4285F4',
        letterSpacing: 0.5,
    },
    dayRow: {
        flexDirection: 'row',
        gap: 6,
        marginBottom: 14,
    },
    dayPill: {
        flex: 1,
        paddingVertical: 10,
        borderRadius: 10,
        alignItems: 'center',
        backgroundColor: Colors.background_dark,
    },
    dayPillSelected: {
        backgroundColor: Colors.tint_dark,
    },
    dayPillText: {
        fontSize: 14,
        fontWeight: '700',
        color: Colors.tabIconDefault,
    },
    dayPillTextSelected: {
        color: Colors.background_light,
    },
    grid: {
        flex: 1,
        backgroundColor: Colors.background_dark,
        borderRadius: 12,
        overflow: 'hidden',
        shadowColor: Colors.tint_dark,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 6,
        elevation: 4,
    },
    gridContent: {
        paddingVertical: 0,
        paddingHorizontal: 0,
        gap: 0,
    },
    gridRow: {
        flexDirection: 'row',
        alignItems: 'stretch',
        height: 44,
        borderBottomWidth: 1,
        borderBottomColor: Colors.icon,
    },
    hourLabel: {
        width: 60,
        fontSize: 12,
        color: Colors.tabIconDefault,
        fontWeight: '500',
        textAlign: 'right',
        textAlignVertical: 'center',
        paddingRight: 12,
    },
    cell: {
        flex: 1,
        backgroundColor: Colors.background_light,
    },
    cellFree: {
        backgroundColor: Colors.success,
    },
});
