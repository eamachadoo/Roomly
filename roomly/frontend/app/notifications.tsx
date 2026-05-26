import React, { useCallback, useState } from 'react';
import {
    View, Text, ScrollView, StyleSheet, TouchableOpacity, ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Colors, Fonts } from '../src/constants/theme';
import { notificationApi, Notification } from '../src/api/notifications';

// ─── helpers ─────────────────────────────────────────────────────────────────

function timeAgo(iso: string): string {
    const diff = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diff / 60_000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days === 1) return 'Yesterday';
    if (days < 7) return `${days}d ago`;
    return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function typeIcon(type: string): keyof typeof Ionicons.glyphMap {
    switch (type) {
        case 'chore_assigned':   return 'person-outline';
        case 'chore_completed':  return 'checkmark-circle-outline';
        case 'expense_added':    return 'cash-outline';
        case 'household_invite': return 'home-outline';
        default:                 return 'notifications-outline';
    }
}

function typeColor(type: string): string {
    switch (type) {
        case 'chore_assigned':   return Colors.tint_dark;
        case 'chore_completed':  return Colors.success;
        case 'expense_added':    return '#c87a1e';
        case 'household_invite': return Colors.tint;
        default:                 return Colors.tabIconDefault;
    }
}

// ─── main screen ─────────────────────────────────────────────────────────────

export default function NotificationsScreen() {
    const insets = useSafeAreaInsets();
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [loading, setLoading] = useState(true);
    const [markingAll, setMarkingAll] = useState(false);
    const [deleting, setDeleting] = useState(false);

    const [selected, setSelected] = useState<Set<number>>(new Set());
    const selecting = selected.size > 0;

    const load = useCallback(async () => {
        const token = await AsyncStorage.getItem('token');
        if (!token) { setLoading(false); return; }
        try {
            const items = await notificationApi.getAll(token);
            setNotifications(items.sort((a, b) =>
                new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
            ));
        } finally {
            setLoading(false);
        }
    }, []);

    useFocusEffect(useCallback(() => { load(); }, [load]));

    const handleMarkRead = async (id: number) => {
        const token = await AsyncStorage.getItem('token');
        if (!token) return;
        try {
            await notificationApi.markRead(id, token);
            setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
        } catch {}
    };

    const handleMarkAllRead = async () => {
        const token = await AsyncStorage.getItem('token');
        if (!token) return;
        setMarkingAll(true);
        try {
            await notificationApi.markAllRead(token);
            setNotifications(prev => prev.map(n => ({ ...n, read: true })));
        } finally {
            setMarkingAll(false);
        }
    };

    const handleLongPress = (id: number) => {
        setSelected(new Set([id]));
    };

    const handleTap = (id: number, read: boolean) => {
        if (selecting) {
            setSelected(prev => {
                const next = new Set(prev);
                next.has(id) ? next.delete(id) : next.add(id);
                return next;
            });
        } else if (!read) {
            handleMarkRead(id);
        }
    };

    const handleCancelSelect = () => setSelected(new Set());

    const handleDeleteSelected = async () => {
        const token = await AsyncStorage.getItem('token');
        if (!token || selected.size === 0) return;
        setDeleting(true);
        try {
            await notificationApi.deleteMany(Array.from(selected), token);
            setNotifications(prev => prev.filter(n => !selected.has(n.id)));
            setSelected(new Set());
        } catch {} finally {
            setDeleting(false);
        }
    };

    const unreadCount = notifications.filter(n => !n.read).length;

    return (
        <View style={styles.screen}>
            {/* Header */}
            <View style={[styles.headerRow, { paddingTop: insets.top }]}>
                {selecting ? (
                    <TouchableOpacity
                        onPress={handleCancelSelect}
                        hitSlop={{ top: 16, bottom: 16, left: 20, right: 20 }}
                        style={styles.backBtn}
                        activeOpacity={0.7}
                    >
                        <Ionicons name="close" size={24} color={Colors.background_light} />
                    </TouchableOpacity>
                ) : (
                    <TouchableOpacity
                        onPress={() => router.back()}
                        hitSlop={{ top: 16, bottom: 16, left: 20, right: 20 }}
                        style={styles.backBtn}
                        activeOpacity={0.7}
                    >
                        <Ionicons name="arrow-back" size={24} color={Colors.background_light} />
                    </TouchableOpacity>
                )}

                <Text style={styles.headerTitle}>
                    {selecting ? `${selected.size} selected` : 'Notifications'}
                </Text>

                {selecting ? (
                    <TouchableOpacity
                        onPress={handleDeleteSelected}
                        disabled={deleting}
                        activeOpacity={0.7}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                        {deleting
                            ? <ActivityIndicator size="small" color={Colors.background_light} />
                            : <Ionicons name="trash-outline" size={22} color={Colors.background_light} />
                        }
                    </TouchableOpacity>
                ) : unreadCount > 0 ? (
                    <TouchableOpacity
                        onPress={handleMarkAllRead}
                        disabled={markingAll}
                        activeOpacity={0.7}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                        {markingAll
                            ? <ActivityIndicator size="small" color={Colors.background_light} />
                            : <Text style={styles.markAllBtn}>Mark all read</Text>
                        }
                    </TouchableOpacity>
                ) : (
                    <View style={styles.headerSpacer} />
                )}
            </View>

            {loading ? (
                <View style={styles.centered}>
                    <ActivityIndicator size="large" color={Colors.tint_dark} />
                </View>
            ) : notifications.length === 0 ? (
                <View style={styles.centered}>
                    <Ionicons name="notifications-off-outline" size={48} color={Colors.background_dark} />
                    <Text style={styles.emptyTitle}>No notifications</Text>
                    <Text style={styles.emptyBody}>You're all caught up!</Text>
                </View>
            ) : (
                <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
                    {notifications.map(n => {
                        const color = typeColor(n.type);
                        const isSelected = selected.has(n.id);
                        return (
                            <TouchableOpacity
                                key={n.id}
                                style={[
                                    styles.item,
                                    !n.read && styles.itemUnread,
                                    isSelected && styles.itemSelected,
                                ]}
                                onPress={() => handleTap(n.id, n.read)}
                                onLongPress={() => handleLongPress(n.id)}
                                delayLongPress={350}
                                activeOpacity={0.7}
                            >
                                {selecting && (
                                    <View style={[styles.checkbox, isSelected && styles.checkboxSelected]}>
                                        {isSelected && <Ionicons name="checkmark" size={13} color="#fff" />}
                                    </View>
                                )}

                                <View style={[styles.iconWrap, { backgroundColor: color + '1a' }]}>
                                    <Ionicons name={typeIcon(n.type)} size={20} color={color} />
                                </View>

                                <View style={styles.itemBody}>
                                    <View style={styles.itemTopRow}>
                                        <Text style={[styles.itemTitle, !n.read && styles.itemTitleUnread]} numberOfLines={1}>
                                            {n.title}
                                        </Text>
                                        <Text style={styles.itemTime}>{timeAgo(n.created_at)}</Text>
                                    </View>
                                    <Text style={styles.itemMessage} numberOfLines={2}>{n.body}</Text>
                                </View>

                                {!selecting && !n.read && <View style={styles.unreadDot} />}
                            </TouchableOpacity>
                        );
                    })}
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
    headerRow: {
        height: 73,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        gap: 12,
        backgroundColor: Colors.tint_dark,
    },
    backBtn: {
        padding: 6,
        marginTop: -6,
    },
    headerTitle: {
        flex: 1,
        fontFamily: Fonts.sifonn,
        fontSize: 20,
        color: Colors.background_light,
    },
    headerSpacer: { width: 70 },
    markAllBtn: {
        fontSize: 13,
        fontWeight: '600',
        color: Colors.background_light,
    },
    // Loading / empty
    centered: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        paddingBottom: 60,
    },
    emptyTitle: {
        fontFamily: Fonts.sifonn,
        fontSize: 18,
        color: Colors.text,
        marginTop: 4,
    },
    emptyBody: {
        fontSize: 14,
        color: Colors.tabIconDefault,
    },
    // List
    list: {
        paddingVertical: 8,
    },
    item: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        backgroundColor: Colors.background_light,
    },
    itemUnread: {
        backgroundColor: Colors.background,
    },
    itemSelected: {
        backgroundColor: Colors.tint_dark + '18',
    },
    // Checkbox
    checkbox: {
        width: 22,
        height: 22,
        borderRadius: 11,
        borderWidth: 2,
        borderColor: Colors.background_dark,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    checkboxSelected: {
        backgroundColor: Colors.tint_dark,
        borderColor: Colors.tint_dark,
    },
    iconWrap: {
        width: 42,
        height: 42,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    itemBody: {
        flex: 1,
        gap: 3,
    },
    itemTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    itemTitle: {
        flex: 1,
        fontSize: 14,
        fontWeight: '500',
        color: Colors.tabIconDefault,
    },
    itemTitleUnread: {
        fontWeight: '700',
        color: Colors.text,
    },
    itemTime: {
        fontSize: 11,
        color: Colors.tabIconDefault,
        flexShrink: 0,
    },
    itemMessage: {
        fontSize: 13,
        color: Colors.tabIconDefault,
        lineHeight: 18,
    },
    unreadDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: Colors.tint_dark,
        flexShrink: 0,
    },
});
