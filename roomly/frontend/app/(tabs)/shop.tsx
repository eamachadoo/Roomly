import React, { useCallback, useRef, useState } from 'react';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { useFocusEffect } from 'expo-router';
import {
    View, Text, ScrollView, StyleSheet, ActivityIndicator,
    TouchableOpacity, Modal, TextInput, LayoutAnimation,
    Platform, UIManager, KeyboardAvoidingView,
} from 'react-native';
import { router } from 'expo-router';

if (Platform.OS === 'android') {
    UIManager.setLayoutAnimationEnabledExperimental?.(true);
}

import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Colors, Fonts } from '../../src/constants/theme';
import { shoppingApi, ShoppingItem } from '../../src/api/shopping';
import { householdApi, HouseholdMember } from '../../src/api/household';
import { useHousehold } from '../../src/context/HouseholdContext';
import KeyboardDismissView from '../../src/components/KeyboardDismissView';

// ─── helpers ─────────────────────────────────────────────────────────────────

const AVATAR_COLORS = ['#3ec7b9', '#008080', '#d2b48c', '#83d593', '#5a4343', '#7c9408'];
function avatarColor(id: number) { return AVATAR_COLORS[id % AVATAR_COLORS.length]; }


// ─── sub-components ──────────────────────────────────────────────────────────

function ItemIcon({ isPersonal, done }: { isPersonal: boolean; done?: boolean }) {
    return (
        <View style={[styles.itemIconWrap, done && styles.itemIconDone]}>
            <Ionicons
                name={isPersonal ? 'person-outline' : 'home-outline'}
                size={18}
                color={done ? Colors.tabIconDefault : Colors.tint_dark}
            />
        </View>
    );
}

function MemberAvatar({ member, size = 28 }: { member: HouseholdMember; size?: number }) {
    const initial = (member.name || member.email || '?')[0].toUpperCase();
    return (
        <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: avatarColor(member.id) }]}>
            <Text style={[styles.avatarText, { fontSize: size * 0.43 }]}>{initial}</Text>
        </View>
    );
}

// ─── main screen ─────────────────────────────────────────────────────────────

export default function ShopScreen() {
    const tabBarHeight = useBottomTabBarHeight();
    const { focusedHousehold } = useHousehold();
    const [items, setItems] = useState<ShoppingItem[]>([]);
    const [members, setMembers] = useState<HouseholdMember[]>([]);
    const [loading, setLoading] = useState(true);
    const [toggling, setToggling] = useState<number | null>(null);

    // filters
    const [filterType, setFilterType] = useState<'all' | 'household' | 'personal'>('all');
    const [filterMemberId, setFilterMemberId] = useState<number | null>(null);
    const [showTypePicker, setShowTypePicker] = useState(false);
    const [showMemberPicker, setShowMemberPicker] = useState(false);

    // delete confirmation
    const [deleteTarget, setDeleteTarget] = useState<ShoppingItem | null>(null);
    const [deleting, setDeleting] = useState(false);

    // add modal
    const [showAdd, setShowAdd] = useState(false);
    const [newName, setNewName] = useState('');
    const [newQty, setNewQty] = useState('');
    const [isPersonal, setIsPersonal] = useState(false);
    const [adding, setAdding] = useState(false);

    const sortTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const load = useCallback(async () => {
        const token = await AsyncStorage.getItem('token');
        if (!token || !focusedHousehold) return;
        try {
            const [fetched, hh] = await Promise.all([
                shoppingApi.getItems(focusedHousehold.id, token),
                householdApi.getHousehold(focusedHousehold.id, token),
            ]);
            setItems(fetched);
            setMembers(hh.members);
        } finally {
            setLoading(false);
        }
    }, [focusedHousehold]);

    useFocusEffect(useCallback(() => { load(); }, [load]));

    // ── filter logic ──
    const visibleItems = items.filter(item => {
        if (filterType === 'household' && item.is_personal) return false;
        if (filterType === 'personal' && !item.is_personal) return false;
        if (filterMemberId !== null && item.added_by_user_id !== filterMemberId) return false;
        return true;
    });
    const incomplete = visibleItems.filter(i => !i.completed);
    const completed = visibleItems.filter(i => i.completed);

    const selectedMember = filterMemberId !== null
        ? members.find(m => m.id === filterMemberId) ?? null
        : null;

    // ── handlers ──
    const handleToggle = async (item: ShoppingItem) => {
        const token = await AsyncStorage.getItem('token');
        if (!token || !focusedHousehold) return;
        setToggling(item.id);
        try {
            if (item.completed) {
                await shoppingApi.uncompleteItem(focusedHousehold.id, item.id, token);
            } else {
                await shoppingApi.completeItem(focusedHousehold.id, item.id, token);
            }
            setItems(prev =>
                prev.map(i => i.id === item.id ? { ...i, completed: !i.completed } : i),
            );
            if (sortTimerRef.current) clearTimeout(sortTimerRef.current);
            sortTimerRef.current = setTimeout(() => {
                LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                setItems(prev => [...prev].sort((a, b) => Number(a.completed) - Number(b.completed)));
            }, 700);
        } finally {
            setToggling(null);
        }
    };

    const handleDelete = (item: ShoppingItem) => setDeleteTarget(item);

    const confirmDelete = async () => {
        if (!deleteTarget || !focusedHousehold) return;
        const token = await AsyncStorage.getItem('token');
        if (!token) return;
        setDeleting(true);
        try {
            await shoppingApi.deleteItem(focusedHousehold.id, deleteTarget.id, token);
            LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
            setItems(prev => prev.filter(i => i.id !== deleteTarget.id));
            setDeleteTarget(null);
        } finally {
            setDeleting(false);
        }
    };

    const handleAdd = async () => {
        if (!newName.trim()) return;
        const token = await AsyncStorage.getItem('token');
        if (!token || !focusedHousehold) return;
        setAdding(true);
        try {
            const added = await shoppingApi.addItem(
                focusedHousehold.id, newName.trim(), isPersonal, token, newQty.trim(),
            );
            LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
            setItems(prev => [added, ...prev]);
            setNewName('');
            setNewQty('');
            setIsPersonal(false);
            setShowAdd(false);
        } finally {
            setAdding(false);
        }
    };

    const closeAdd = () => { setShowAdd(false); setNewName(''); setNewQty(''); setIsPersonal(false); };


    // ── render ──
    if (loading) {
        return (
            <View style={styles.centered}>
                <ActivityIndicator size="large" color={Colors.tint_dark} />
            </View>
        );
    }

    return (
        <>
            <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingBottom: tabBarHeight + 16 }]}>

                {/* ── Header ── */}
                <View style={styles.header}>
                    <View style={styles.headerRow}>
                        <Text style={styles.headerTitle}>Shopping List</Text>
                        {(() => {
                            const hasCompleted = items.some(i => i.completed);
                            return (
                                <TouchableOpacity
                                    style={[styles.finalizeBtn, !hasCompleted && { opacity: 0.4 }]}
                                    onPress={() => router.push('/shop-finalize')}
                                    activeOpacity={0.85}
                                    disabled={!hasCompleted}
                                >
                                    <Ionicons name="checkmark-done-outline" size={15} color={Colors.background_light} />
                                    <Text style={styles.finalizeBtnText}>Done Shopping</Text>
                                </TouchableOpacity>
                            );
                        })()}
                    </View>
                    <Text style={styles.headerSub}>
                        {incomplete.length} item{incomplete.length !== 1 ? 's' : ''} to get
                    </Text>
                </View>

                {/* ── Filters ── */}
                <View style={styles.filterBar}>
                    {/* Type dropdown */}
                    <TouchableOpacity
                        style={[styles.dropdownPill, filterType !== 'all' && styles.dropdownPillActive]}
                        onPress={() => setShowTypePicker(true)}
                        activeOpacity={0.8}
                    >
                        <Ionicons
                            name={filterType === 'personal' ? 'person-outline' : filterType === 'household' ? 'home-outline' : 'list-outline'}
                            size={13}
                            color={filterType !== 'all' ? Colors.background_light : Colors.tint_dark}
                        />
                        <Text style={[styles.dropdownPillText, filterType !== 'all' && styles.dropdownPillTextActive]} numberOfLines={1}>
                            {filterType === 'all' ? 'All Items' : filterType === 'household' ? 'Household' : 'Personal'}
                        </Text>
                        <Ionicons name="chevron-down" size={12} color={filterType !== 'all' ? Colors.background_light : Colors.tint_dark} />
                    </TouchableOpacity>

                    {/* Member dropdown */}
                    <TouchableOpacity
                        style={[styles.dropdownPill, filterMemberId !== null && styles.dropdownPillActive]}
                        onPress={() => setShowMemberPicker(true)}
                        activeOpacity={0.8}
                    >
                        {selectedMember
                            ? <MemberAvatar member={selectedMember} size={18} />
                            : <Ionicons name="people-outline" size={13} color={filterMemberId !== null ? Colors.background_light : Colors.tint_dark} />
                        }
                        <Text style={[styles.dropdownPillText, filterMemberId !== null && styles.dropdownPillTextActive]} numberOfLines={1}>
                            {selectedMember ? (selectedMember.name || selectedMember.email) : 'Everyone'}
                        </Text>
                        <Ionicons name="chevron-down" size={12} color={filterMemberId !== null ? Colors.background_light : Colors.tint_dark} />
                    </TouchableOpacity>
                </View>

                {/* ── Items container ── */}
                <View style={styles.section}>

                    {/* ── Add item button ── */}
                    <TouchableOpacity
                        style={styles.addBtn}
                        onPress={() => setShowAdd(true)}
                        activeOpacity={0.8}
                    >
                        <Ionicons name="add-circle-outline" size={18} color={Colors.tint_dark} />
                        <Text style={styles.addBtnText}>Add Item</Text>
                    </TouchableOpacity>

                    {visibleItems.length === 0 ? (
                        <View style={styles.emptyState}>
                            <Ionicons name="cart-outline" size={40} color={Colors.background_dark} />
                            <Text style={styles.emptyText}>
                                {items.length === 0 ? 'Nothing on the list yet' : 'No items match the filter'}
                            </Text>
                        </View>
                    ) : (
                        <>
                            {incomplete.map(item => (
                                <View key={item.id} style={styles.itemCard}>
                                    <ItemIcon isPersonal={item.is_personal} />
                                    <View style={styles.itemInfo}>
                                        <Text style={styles.itemName}>{item.name}</Text>
                                        {!!item.quantity && (
                                            <Text style={styles.qtyText}>{item.quantity}</Text>
                                        )}
                                    </View>
                                    <TouchableOpacity
                                        style={styles.deleteBtn}
                                        onPress={() => handleDelete(item)}
                                        activeOpacity={0.7}
                                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                    >
                                        <Ionicons name="trash-outline" size={16} color={Colors.tabIconDefault} />
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={styles.checkBtn}
                                        onPress={() => handleToggle(item)}
                                        disabled={toggling === item.id}
                                        activeOpacity={0.7}
                                    >
                                        {toggling === item.id
                                            ? <ActivityIndicator size="small" color={Colors.success_light} />
                                            : null}
                                    </TouchableOpacity>
                                </View>
                            ))}

                            {completed.length > 0 && (
                                <>
                                    <View style={styles.separator}>
                                        <View style={styles.separatorLine} />
                                        <Text style={styles.separatorText}>Bought</Text>
                                        <View style={styles.separatorLine} />
                                    </View>
                                    {completed.map(item => (
                                        <View key={item.id} style={styles.itemCard}>
                                            <ItemIcon isPersonal={item.is_personal} done />
                                            <View style={styles.itemInfo}>
                                                <Text style={[styles.itemName, styles.itemNameDone]}>
                                                    {item.name}
                                                </Text>
                                                {!!item.quantity && (
                                                    <Text style={[styles.qtyText, styles.qtyTextDone]}>
                                                        {item.quantity}
                                                    </Text>
                                                )}
                                            </View>
                                            <TouchableOpacity
                                                style={styles.deleteBtn}
                                                onPress={() => handleDelete(item)}
                                                activeOpacity={0.7}
                                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                            >
                                                <Ionicons name="trash-outline" size={16} color={Colors.tabIconDefault} />
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={styles.checkBtnDone}
                                                onPress={() => handleToggle(item)}
                                                disabled={toggling === item.id}
                                                activeOpacity={0.7}
                                            >
                                                {toggling === item.id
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

            </ScrollView>

            {/* ── Delete confirmation modal ── */}
            <Modal
                visible={!!deleteTarget}
                transparent
                animationType="fade"
                statusBarTranslucent
                onRequestClose={() => setDeleteTarget(null)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalCard}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Remove Item</Text>
                            <TouchableOpacity
                                onPress={() => setDeleteTarget(null)}
                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                activeOpacity={0.7}
                            >
                                <Ionicons name="close" size={22} color={Colors.tabIconDefault} />
                            </TouchableOpacity>
                        </View>
                        <Text style={styles.deleteMessage}>
                            Remove <Text style={styles.deleteItemName}>{deleteTarget?.name}</Text> from the list?
                        </Text>
                        <TouchableOpacity
                            style={[styles.confirmBtn, styles.confirmBtnDelete, deleting && { opacity: 0.5 }]}
                            onPress={confirmDelete}
                            disabled={deleting}
                            activeOpacity={0.8}
                        >
                            {deleting
                                ? <ActivityIndicator color={Colors.background_light} />
                                : <Text style={styles.confirmText}>Remove</Text>}
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>

            {/* ── Type picker modal ── */}
            <Modal
                visible={showTypePicker}
                transparent
                animationType="fade"
                statusBarTranslucent
                onRequestClose={() => setShowTypePicker(false)}
            >
                <TouchableOpacity
                    style={styles.modalOverlay}
                    activeOpacity={1}
                    onPress={() => setShowTypePicker(false)}
                >
                    <View style={styles.pickerCard}>
                        <Text style={styles.pickerTitle}>Filter by type</Text>
                        {([
                            { value: 'all', label: 'All Items', icon: 'list-outline' },
                            { value: 'household', label: 'Household', icon: 'home-outline' },
                            { value: 'personal', label: 'Personal', icon: 'person-outline' },
                        ] as const).map(opt => (
                            <TouchableOpacity
                                key={opt.value}
                                style={[styles.pickerRow, filterType === opt.value && styles.pickerRowActive]}
                                onPress={() => { setFilterType(opt.value); setShowTypePicker(false); }}
                                activeOpacity={0.8}
                            >
                                <View style={[styles.avatar, { width: 32, height: 32, borderRadius: 16, backgroundColor: Colors.background_dark }]}>
                                    <Ionicons name={opt.icon} size={16} color={Colors.tabIconDefault} />
                                </View>
                                <Text style={styles.pickerName}>{opt.label}</Text>
                                {filterType === opt.value && (
                                    <Ionicons name="checkmark" size={18} color={Colors.tint_dark} />
                                )}
                            </TouchableOpacity>
                        ))}
                    </View>
                </TouchableOpacity>
            </Modal>

            {/* ── Member picker modal ── */}
            <Modal
                visible={showMemberPicker}
                transparent
                animationType="fade"
                statusBarTranslucent
                onRequestClose={() => setShowMemberPicker(false)}
            >
                <TouchableOpacity
                    style={styles.modalOverlay}
                    activeOpacity={1}
                    onPress={() => setShowMemberPicker(false)}
                >
                    <View style={styles.pickerCard}>
                        <Text style={styles.pickerTitle}>Filter by member</Text>

                        {/* Everyone option */}
                        <TouchableOpacity
                            style={[styles.pickerRow, filterMemberId === null && styles.pickerRowActive]}
                            onPress={() => { setFilterMemberId(null); setShowMemberPicker(false); }}
                            activeOpacity={0.8}
                        >
                            <View style={[styles.avatar, { width: 32, height: 32, borderRadius: 16, backgroundColor: Colors.background_dark }]}>
                                <Ionicons name="people-outline" size={16} color={Colors.tabIconDefault} />
                            </View>
                            <Text style={styles.pickerName}>Everyone</Text>
                            {filterMemberId === null && (
                                <Ionicons name="checkmark" size={18} color={Colors.tint_dark} />
                            )}
                        </TouchableOpacity>

                        {members.map(m => (
                            <TouchableOpacity
                                key={m.id}
                                style={[styles.pickerRow, filterMemberId === m.id && styles.pickerRowActive]}
                                onPress={() => { setFilterMemberId(m.id); setShowMemberPicker(false); }}
                                activeOpacity={0.8}
                            >
                                <MemberAvatar member={m} size={32} />
                                <Text style={styles.pickerName}>{m.name || m.email}</Text>
                                {filterMemberId === m.id && (
                                    <Ionicons name="checkmark" size={18} color={Colors.tint_dark} />
                                )}
                            </TouchableOpacity>
                        ))}
                    </View>
                </TouchableOpacity>
            </Modal>

            {/* ── Add item modal ── */}
            <Modal
                visible={showAdd}
                transparent
                animationType="fade"
                statusBarTranslucent
                onRequestClose={closeAdd}
            >
                <KeyboardAvoidingView
                    style={styles.modalOverlay}
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                >
                    <KeyboardDismissView style={styles.modalDismissArea}>
                        <View style={styles.modalCard}>
                            <View style={styles.modalHeader}>
                                <Text style={styles.modalTitle}>Add Item</Text>
                                <TouchableOpacity
                                    onPress={closeAdd}
                                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                    activeOpacity={0.7}
                                >
                                    <Ionicons name="close" size={22} color={Colors.tabIconDefault} />
                                </TouchableOpacity>
                            </View>

                            <Text style={styles.modalLabel}>Item name</Text>
                            <TextInput
                                style={styles.modalInput}
                                placeholder="e.g. Milk"
                                placeholderTextColor={Colors.tabIconDefault}
                                value={newName}
                                onChangeText={setNewName}
                                autoFocus
                                returnKeyType="next"
                            />

                            <Text style={styles.modalLabel}>Quantity (optional)</Text>
                            <TextInput
                                style={styles.modalInput}
                                placeholder="e.g. 2, 1 kg"
                                placeholderTextColor={Colors.tabIconDefault}
                                value={newQty}
                                onChangeText={setNewQty}
                                returnKeyType="done"
                            />

                            <Text style={styles.modalLabel}>For</Text>
                            <View style={styles.toggleRow}>
                                <TouchableOpacity
                                    style={[styles.toggleBtn, !isPersonal && styles.toggleBtnActive]}
                                    onPress={() => setIsPersonal(false)}
                                    activeOpacity={0.8}
                                >
                                    <Ionicons
                                        name="home-outline"
                                        size={16}
                                        color={!isPersonal ? Colors.background_light : Colors.tint_dark}
                                    />
                                    <Text style={[styles.toggleText, !isPersonal && styles.toggleTextActive]}>
                                        Household
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.toggleBtn, isPersonal && styles.toggleBtnActive]}
                                    onPress={() => setIsPersonal(true)}
                                    activeOpacity={0.8}
                                >
                                    <Ionicons
                                        name="person-outline"
                                        size={16}
                                        color={isPersonal ? Colors.background_light : Colors.tint_dark}
                                    />
                                    <Text style={[styles.toggleText, isPersonal && styles.toggleTextActive]}>
                                        Personal
                                    </Text>
                                </TouchableOpacity>
                            </View>

                            <TouchableOpacity
                                style={[styles.confirmBtn, (!newName.trim() || adding) && { opacity: 0.5 }]}
                                onPress={handleAdd}
                                disabled={!newName.trim() || adding}
                                activeOpacity={0.8}
                            >
                                {adding
                                    ? <ActivityIndicator color={Colors.background_light} />
                                    : <Text style={styles.confirmText}>Add</Text>}
                            </TouchableOpacity>
                        </View>
                    </KeyboardDismissView>
                </KeyboardAvoidingView>
            </Modal>
        </>
    );
}

// ─── styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
    screen: {
        flex: 1,
        backgroundColor: Colors.background_light,
    },
    content: {
        padding: 16,
        paddingBottom: 32,
        gap: 12,
    },
    centered: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: Colors.background_light,
    },
    // Header
    header: {
        paddingHorizontal: 4,
        paddingVertical: 4,
        gap: 4,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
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
    // Filter bar
    filterBar: {
        flexDirection: 'row',
        gap: 8,
    },
    dropdownPill: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 20,
        backgroundColor: Colors.background,
        borderWidth: 1.5,
        borderColor: Colors.tint_dark,
    },
    dropdownPillActive: {
        backgroundColor: Colors.tint_dark,
    },
    dropdownPillText: {
        flex: 1,
        fontSize: 13,
        fontWeight: '600',
        color: Colors.tint_dark,
    },
    dropdownPillTextActive: {
        color: Colors.background_light,
    },
    // Section container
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
    emptyState: {
        alignItems: 'center',
        paddingVertical: 32,
        gap: 8,
    },
    emptyText: {
        fontSize: 14,
        color: Colors.tabIconDefault,
    },
    // Item card
    itemCard: {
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
    itemIconWrap: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: Colors.background,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    itemIconDone: {
        opacity: 0.45,
    },
    itemInfo: {
        flex: 1,
        gap: 2,
    },
    itemName: {
        fontSize: 14,
        fontWeight: '600',
        color: Colors.text,
    },
    itemNameDone: {
        color: Colors.tabIconDefault,
        textDecorationLine: 'line-through',
    },
    qtyText: {
        fontSize: 12,
        color: Colors.tabIconDefault,
    },
    qtyTextDone: {
        textDecorationLine: 'line-through',
    },
    deleteBtn: {
        padding: 4,
        flexShrink: 0,
    },
    checkBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        borderWidth: 2,
        borderColor: Colors.success_light,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    checkBtnDone: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: Colors.success_light,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    // Separator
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
    // Add button
    addBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: Colors.background_light,
        borderRadius: 12,
        padding: 14,
        borderWidth: 1.5,
        borderColor: Colors.tint_dark,
        borderStyle: 'dashed',
    },
    addBtnText: {
        fontSize: 15,
        fontWeight: '600',
        color: Colors.tint_dark,
    },
    // Avatars
    avatar: {
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    avatarText: {
        fontWeight: '700',
        color: '#fff',
    },
    // Modal shared
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.45)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    modalDismissArea: {
        width: '100%',
        justifyContent: 'center',
        alignItems: 'center',
    },
    // Member picker
    pickerCard: {
        width: '100%',
        backgroundColor: Colors.background,
        borderRadius: 20,
        padding: 20,
        gap: 4,
    },
    pickerTitle: {
        fontFamily: Fonts.sifonn,
        fontSize: 16,
        color: Colors.text,
        marginBottom: 8,
    },
    pickerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 10,
        paddingHorizontal: 8,
        borderRadius: 12,
    },
    pickerRowActive: {
        backgroundColor: Colors.background_light,
    },
    pickerName: {
        flex: 1,
        fontSize: 14,
        fontWeight: '600',
        color: Colors.text,
    },
    // Add item modal
    modalCard: {
        width: '100%',
        backgroundColor: Colors.background,
        borderRadius: 20,
        padding: 24,
        gap: 12,
    },
    modalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 4,
    },
    modalTitle: {
        fontFamily: Fonts.sifonn,
        fontSize: 20,
        color: Colors.text,
    },
    modalLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: Colors.tabIconDefault,
        textTransform: 'uppercase',
        letterSpacing: 0.8,
        marginBottom: -4,
    },
    modalInput: {
        backgroundColor: Colors.background_light,
        borderRadius: 12,
        padding: 14,
        fontSize: 15,
        color: Colors.text,
    },
    toggleRow: {
        flexDirection: 'row',
        gap: 10,
    },
    toggleBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 10,
        borderRadius: 12,
        backgroundColor: Colors.background_light,
        borderWidth: 1.5,
        borderColor: Colors.tint_dark,
    },
    toggleBtnActive: {
        backgroundColor: Colors.tint_dark,
    },
    toggleText: {
        fontSize: 14,
        fontWeight: '600',
        color: Colors.tint_dark,
    },
    toggleTextActive: {
        color: Colors.background_light,
    },
    deleteMessage: {
        fontSize: 14,
        color: Colors.tabIconDefault,
        lineHeight: 20,
    },
    deleteItemName: {
        fontWeight: '700',
        color: Colors.text,
    },
    confirmBtn: {
        paddingVertical: 14,
        borderRadius: 12,
        backgroundColor: Colors.tint_dark,
        alignItems: 'center',
    },
    confirmBtnDelete: {
        backgroundColor: Colors.error,
    },
    confirmText: {
        fontSize: 15,
        fontWeight: '600',
        color: Colors.background_light,
    },
    // Finalize button
    finalizeBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: Colors.success,
        borderRadius: 20,
        paddingVertical: 7,
        paddingHorizontal: 12,
    },
    finalizeBtnText: {
        fontSize: 13,
        fontWeight: '700',
        color: Colors.background_light,
    },
});
