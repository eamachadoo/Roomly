import React, { useCallback, useState } from 'react';
import {
    View, Text, ScrollView, StyleSheet, TouchableOpacity, ActivityIndicator, Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Colors, Fonts } from '../src/constants/theme';
import { notificationApi, Notification } from '../src/api/notifications';
import AlertModal from '../src/components/AlertModal';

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

const TYPE_ICON: Record<string, keyof typeof Ionicons.glyphMap> = {
    chore_assigned:   'person-outline',
    chore_completed:  'checkmark-circle-outline',
    chore_overdue:    'alert-circle-outline',
    expense_added:    'cash-outline',
    debt_aging:       'warning-outline',
    debt_settled:     'checkmark-circle-outline',
    debt_reminder:    'alarm-outline',
    going_shopping:   'cart-outline',
    household_invite: 'home-outline',
    member_left:      'person-remove-outline',
    you_were_removed: 'close-circle-outline',
    schedule_changed: 'calendar-outline',
};

const TYPE_COLOR: Record<string, string> = {
    chore_assigned:   Colors.tint_dark,
    chore_completed:  Colors.success,
    chore_overdue:    Colors.error,
    expense_added:    '#c87a1e',
    debt_aging:       Colors.error,
    debt_settled:     Colors.success,
    debt_reminder:    '#c87a1e',
    going_shopping:   Colors.tint_dark,
    household_invite: Colors.tint,
    member_left:      Colors.tabIconDefault,
    you_were_removed: Colors.error,
    schedule_changed: Colors.tint_dark,
};

const PRIORITY_ACCENT: Record<string, string> = {
    critical: Colors.error,
    high:     '#c87a1e',
    normal:   'transparent',
    low:      'transparent',
};

const PRIORITY_BADGE: Record<string, { label: string; color: string } | null> = {
    critical: { label: 'Urgent', color: Colors.error },
    high:     { label: 'Important', color: '#c87a1e' },
    normal:   null,
    low:      null,
};

function notifIcon(type: string): keyof typeof Ionicons.glyphMap {
    return TYPE_ICON[type] ?? 'notifications-outline';
}

function notifColor(type: string): string {
    return TYPE_COLOR[type] ?? Colors.tabIconDefault;
}

function renderItem(
    n: Notification,
    selected: Set<number>,
    selecting: boolean,
    onTap: (id: number, read: boolean, type: string) => void,
    onLongPress: (id: number) => void,
) {
    const color = notifColor(n.type);
    const priority = n.priority ?? 'normal';
    const accentColor = PRIORITY_ACCENT[priority] ?? 'transparent';
    const badge = !n.read ? (PRIORITY_BADGE[priority] ?? null) : null;
    const isSelected = selected.has(n.id);
    const isCritical = priority === 'critical';

    return (
        <TouchableOpacity
            key={n.id}
            style={[
                styles.item,
                !n.read && styles.itemUnread,
                !n.read && isCritical && styles.itemCritical,
                isSelected && styles.itemSelected,
            ]}
            onPress={() => onTap(n.id, n.read, n.type)}
            onLongPress={() => onLongPress(n.id)}
            delayLongPress={350}
            activeOpacity={0.7}
        >
            {accentColor !== 'transparent' && (
                <View style={[styles.accentBar, { backgroundColor: accentColor }]} />
            )}

            {selecting && (
                <View style={[styles.checkbox, isSelected && styles.checkboxSelected]}>
                    {isSelected && <Ionicons name="checkmark" size={13} color="#fff" />}
                </View>
            )}

            <View style={[styles.iconWrap, { backgroundColor: color + '1a' }]}>
                <Ionicons name={notifIcon(n.type)} size={20} color={color} />
            </View>

            <View style={styles.itemBody}>
                <View style={styles.itemTopRow}>
                    <Text
                        style={[
                            styles.itemTitle,
                            !n.read && styles.itemTitleUnread,
                            !n.read && isCritical && { color: Colors.error },
                        ]}
                        numberOfLines={1}
                    >
                        {n.title}
                    </Text>
                    <Text style={styles.itemTime}>{timeAgo(n.created_at)}</Text>
                </View>
                <Text style={styles.itemMessage} numberOfLines={2}>{n.body}</Text>
                {badge && (
                    <View style={[styles.priorityBadge, { backgroundColor: badge.color + '18', borderColor: badge.color + '40' }]}>
                        <Text style={[styles.priorityBadgeText, { color: badge.color }]}>{badge.label}</Text>
                    </View>
                )}
            </View>

            {!selecting && !n.read && (
                <View style={[styles.unreadDot, { backgroundColor: accentColor !== 'transparent' ? accentColor : Colors.tint_dark }]} />
            )}
        </TouchableOpacity>
    );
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
    const [mbwayModal, setMbwayModal] = useState<{ visible: boolean; body: string }>({ visible: false, body: '' });
    const [settleModal, setSettleModal] = useState<{ visible: boolean; body: string }>({ visible: false, body: '' });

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

    const handleTap = (id: number, read: boolean, type: string) => {
        if (selecting) {
            setSelected(prev => {
                const next = new Set(prev);
                next.has(id) ? next.delete(id) : next.add(id);
                return next;
            });
            return;
        }
        if (!read) handleMarkRead(id);
        if (type === 'debt_reminder') {
            const notif = notifications.find(n => n.id === id);
            setMbwayModal({ visible: true, body: notif?.body ?? '' });
        }
        if (type === 'debt_settled') {
            const notif = notifications.find(n => n.id === id);
            setSettleModal({ visible: true, body: notif?.body ?? '' });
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

    const priorityRank: Record<string, number> = { critical: 0, high: 1, normal: 2, low: 3 };
    const urgentGroup = notifications.filter(n => !n.read && (n.priority === 'critical' || n.priority === 'high'))
        .sort((a, b) => (priorityRank[a.priority] ?? 2) - (priorityRank[b.priority] ?? 2) || new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    const urgentIds = new Set(urgentGroup.map(n => n.id));
    const restGroup = notifications
        .filter(n => !urgentIds.has(n.id))
        .sort((a, b) => {
            if (a.read !== b.read) return a.read ? 1 : -1;
            return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        });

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
                    {urgentGroup.length > 0 && (
                        <>
                            <Text style={styles.sectionHeader}>Needs attention</Text>
                            {urgentGroup.map(n => renderItem(n, selected, selecting, handleTap, handleLongPress))}
                            {restGroup.length > 0 && <Text style={styles.sectionHeader}>Earlier</Text>}
                        </>
                    )}
                    {restGroup.map(n => renderItem(n, selected, selecting, handleTap, handleLongPress))}
                </ScrollView>
            )}

            {/* Debt settlement confirmation modal */}
            <AlertModal
                visible={settleModal.visible}
                title="Confirm payment received"
                message={settleModal.body}
                confirmLabel="Confirm"
                onConfirm={() => setSettleModal({ visible: false, body: '' })}
                onClose={() => setSettleModal({ visible: false, body: '' })}
            />

            {/* MBWay payment modal */}
            <Modal
                transparent
                animationType="slide"
                visible={mbwayModal.visible}
                onRequestClose={() => setMbwayModal({ visible: false, body: '' })}
                statusBarTranslucent
            >
                <TouchableOpacity
                    style={mbStyles.overlay}
                    activeOpacity={1}
                    onPress={() => setMbwayModal({ visible: false, body: '' })}
                >
                    <TouchableOpacity activeOpacity={1} style={mbStyles.sheet}>
                        {/* MBWay header */}
                        <View style={mbStyles.header}>
                            <View style={mbStyles.logoRow}>
                                <View style={mbStyles.logoBox}>
                                    <Text style={mbStyles.logoBoxText}>MB</Text>
                                </View>
                                <Text style={mbStyles.logoWordWay}>WAY</Text>
                            </View>
                        </View>

                        {/* Body */}
                        <View style={mbStyles.body}>
                            <Text style={mbStyles.reminderLabel}>Payment reminder</Text>
                            <Text style={mbStyles.reminderBody}>{mbwayModal.body}</Text>
                        </View>

                        {/* MBWay button */}
                        <TouchableOpacity style={mbStyles.mbwayBtn} activeOpacity={0.85}>
                            <View style={mbStyles.mbwayBtnLogoWrap}>
                                <Text style={mbStyles.mbwayBtnLogoText}>MB</Text>
                            </View>
                            <Text style={mbStyles.mbwayBtnLabel}>Pay with MB WAY</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            onPress={() => setMbwayModal({ visible: false, body: '' })}
                            style={mbStyles.dismissBtn}
                            activeOpacity={0.7}
                        >
                            <Text style={mbStyles.dismissText}>Dismiss</Text>
                        </TouchableOpacity>
                    </TouchableOpacity>
                </TouchableOpacity>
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
    sectionHeader: {
        fontFamily: Fonts.sifonn,
        fontSize: 12,
        color: Colors.tabIconDefault,
        paddingHorizontal: 16,
        paddingTop: 12,
        paddingBottom: 4,
        textTransform: 'uppercase',
        letterSpacing: 0.8,
    },
    item: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        backgroundColor: Colors.background_light,
        overflow: 'hidden',
    },
    itemUnread: {
        backgroundColor: Colors.background,
    },
    itemCritical: {
        backgroundColor: Colors.error + '0c',
    },
    itemSelected: {
        backgroundColor: Colors.tint_dark + '18',
    },
    // Left accent bar
    accentBar: {
        position: 'absolute',
        left: 0,
        top: 0,
        bottom: 0,
        width: 3,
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
    priorityBadge: {
        alignSelf: 'flex-start',
        marginTop: 4,
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 6,
        borderWidth: 1,
    },
    priorityBadgeText: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.3,
    },
    unreadDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        flexShrink: 0,
    },
});

const MB_RED = '#C8102E';
const MB_BLACK = '#1a1a1a';

const mbStyles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.45)',
        justifyContent: 'flex-end',
    },
    sheet: {
        backgroundColor: Colors.background_light,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        paddingBottom: 36,
        overflow: 'hidden',
    },
    header: {
        backgroundColor: Colors.tint_dark,
        paddingVertical: 20,
        paddingHorizontal: 24,
        alignItems: 'center',
    },
    logoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    logoBox: {
        backgroundColor: MB_RED,
        borderRadius: 6,
        paddingHorizontal: 7,
        paddingVertical: 3,
    },
    logoBoxText: {
        color: '#fff',
        fontWeight: '900',
        fontSize: 18,
        letterSpacing: 1,
    },
    logoWordWay: {
        color: Colors.background_light,
        fontWeight: '900',
        fontSize: 22,
        letterSpacing: 2,
    },
    body: {
        paddingHorizontal: 24,
        paddingTop: 24,
        paddingBottom: 20,
        gap: 8,
    },
    reminderLabel: {
        fontSize: 12,
        fontWeight: '700',
        color: Colors.tabIconDefault,
        textTransform: 'uppercase',
        letterSpacing: 0.8,
    },
    reminderBody: {
        fontSize: 15,
        color: Colors.text,
        lineHeight: 22,
    },
    mbwayBtn: {
        marginHorizontal: 24,
        backgroundColor: Colors.text,
        borderRadius: 14,
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 14,
        paddingHorizontal: 20,
        gap: 12,
    },
    mbwayBtnLogoWrap: {
        backgroundColor: MB_RED,
        borderRadius: 6,
        paddingHorizontal: 5,
        paddingVertical: 2,
    },
    mbwayBtnLogoText: {
        color: '#fff',
        fontWeight: '900',
        fontSize: 13,
        letterSpacing: 0.5,
    },
    mbwayBtnLabel: {
        flex: 1,
        color: '#fff',
        fontWeight: '700',
        fontSize: 16,
        textAlign: 'center',
        marginRight: 30,
    },
    dismissBtn: {
        marginTop: 16,
        alignItems: 'center',
    },
    dismissText: {
        fontSize: 14,
        color: Colors.tabIconDefault,
        fontWeight: '600',
    },
});
