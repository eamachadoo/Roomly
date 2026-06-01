import React, { useState, useEffect } from 'react';
import {
    View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Fonts } from '../src/constants/theme';
import { choreApi } from '../src/api/chore';
import AlertModal from '../src/components/AlertModal';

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

function freeSlotsToSchedule(freeSlots: Record<string, number[]>): Schedule {
    const s: Schedule = {};
    Object.entries(freeSlots).forEach(([key, hours]) => {
        const idx = DAY_KEYS.indexOf(key);
        if (idx < 0) return;
        s[idx] = {};
        hours.forEach(h => { s[idx][h] = true; });
    });
    return s;
}

function scheduleToFreeSlots(schedule: Schedule): Record<string, number[]> {
    const slots: Record<string, number[]> = {};
    Object.entries(schedule).forEach(([dayIdx, hours]) => {
        const free = Object.entries(hours)
            .filter(([, v]) => v)
            .map(([h]) => Number(h));
        if (free.length > 0) slots[DAY_KEYS[Number(dayIdx)]] = free;
    });
    return slots;
}

export default function ScheduleEditScreen() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const [selectedDay, setSelectedDay] = useState(0);
    const [schedule, setSchedule] = useState<Schedule>({});
    const [isSaving, setIsSaving] = useState(false);
    const [alert, setAlert] = useState({ visible: false, title: '', message: '' });

    useEffect(() => {
        (async () => {
            const token = await AsyncStorage.getItem('token');
            if (token) {
                try {
                    const freeSlots = await choreApi.getMySchedule(token);
                    // Sync the local cache with the authoritative backend value.
                    await AsyncStorage.setItem('schedule_preferences', JSON.stringify(freeSlots));
                    setSchedule(freeSlotsToSchedule(freeSlots));
                    return;
                } catch {}
            }
            // Fall back to local cache if the network call fails.
            const raw = await AsyncStorage.getItem('schedule_preferences').catch(() => null);
            if (raw) {
                try { setSchedule(freeSlotsToSchedule(JSON.parse(raw))); } catch {}
            }
        })();
    }, []);

    const isFree = (day: number, hour: number) => schedule[day]?.[hour] ?? false;

    const toggleCell = (day: number, hour: number) => {
        setSchedule(prev => {
            const dayMap = { ...(prev[day] ?? {}) };
            dayMap[hour] = !dayMap[hour];
            return { ...prev, [day]: dayMap };
        });
    };

    const handleSave = async () => {
        setIsSaving(true);
        try {
            const freeSlots = scheduleToFreeSlots(schedule);
            await AsyncStorage.setItem('schedule_preferences', JSON.stringify(freeSlots));
            const token = await AsyncStorage.getItem('token');
            if (token) {
                await choreApi.setMySchedule(freeSlots, token);
            }
            router.back();
        } catch (err: any) {
            setAlert({ visible: true, title: 'Save Failed', message: err.message });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <View style={styles.screen}>
            <View style={[styles.header, { paddingTop: insets.top + 12, height: 73 + insets.top }]}>
                <TouchableOpacity
                    style={styles.backBtn}
                    onPress={() => router.back()}
                    activeOpacity={0.7}
                    hitSlop={{ top: 10, bottom: 10, left: 16, right: 16 }}
                >
                    <Ionicons name="arrow-back" size={24} color={Colors.background_light} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>My Schedule</Text>
                <TouchableOpacity
                    style={styles.saveBtn}
                    onPress={handleSave}
                    disabled={isSaving}
                    activeOpacity={0.8}
                >
                    {isSaving
                        ? <ActivityIndicator size="small" color={Colors.background_light} />
                        : <Text style={styles.saveBtnText}>Save</Text>
                    }
                </TouchableOpacity>
            </View>

            <View style={styles.body}>
                <Text style={styles.intro}>
                    Select the hours you are generally free. This helps assign chores on days that work for you.
                </Text>

                <View style={styles.dayRow}>
                    {DAY_LABELS.map((label, i) => {
                        const hasSlots = Object.values(schedule[i] ?? {}).some(Boolean);
                        return (
                            <TouchableOpacity
                                key={i}
                                style={[
                                    styles.dayPill,
                                    selectedDay === i && styles.dayPillSelected,
                                    hasSlots && selectedDay !== i && styles.dayPillActive,
                                ]}
                                onPress={() => setSelectedDay(i)}
                                activeOpacity={0.7}
                            >
                                <Text style={[
                                    styles.dayPillText,
                                    selectedDay === i && styles.dayPillTextSelected,
                                    hasSlots && selectedDay !== i && styles.dayPillTextActive,
                                ]}>
                                    {label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>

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
            </View>

            <AlertModal
                visible={alert.visible}
                title={alert.title}
                message={alert.message}
                onClose={() => setAlert({ ...alert, visible: false })}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    screen: {
        flex: 1,
        backgroundColor: Colors.background_light,
    },
    header: {
        height: 73,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        gap: 12,
        backgroundColor: Colors.tint_dark,
    },
    backBtn: {
        padding: 6,
    },
    headerTitle: {
        flex: 1,
        fontFamily: Fonts.sifonn,
        fontSize: 20,
        color: Colors.background_light,
    },
    saveBtn: {
        paddingHorizontal: 14,
        paddingVertical: 7,
        backgroundColor: 'rgba(255,255,255,0.2)',
        borderRadius: 20,
        minWidth: 60,
        alignItems: 'center',
    },
    saveBtnText: {
        color: Colors.background_light,
        fontWeight: '700',
        fontSize: 14,
    },
    body: {
        flex: 1,
        padding: 20,
        paddingTop: 16,
        paddingBottom: 24,
    },
    intro: {
        fontSize: 14,
        color: Colors.tabIconDefault,
        lineHeight: 21,
        marginBottom: 16,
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
    dayPillActive: {
        backgroundColor: Colors.background_dark,
        borderWidth: 1.5,
        borderColor: Colors.tint_dark,
    },
    dayPillText: {
        fontSize: 14,
        fontWeight: '700',
        color: Colors.tabIconDefault,
    },
    dayPillTextSelected: {
        color: Colors.background_light,
    },
    dayPillTextActive: {
        color: Colors.tint_dark,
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
