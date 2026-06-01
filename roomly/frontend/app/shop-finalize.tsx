import React, { useCallback, useEffect, useState } from 'react';
import {
    View, Text, ScrollView, StyleSheet, ActivityIndicator,
    TouchableOpacity, TextInput, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AlertModal from '../src/components/AlertModal';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Colors, Fonts } from '../src/constants/theme';
import { shoppingApi, ShoppingItem } from '../src/api/shopping';
import { financeApi } from '../src/api/finance';
import { householdApi, HouseholdMember } from '../src/api/household';
import { api } from '../src/api/auth';
import { useHousehold } from '../src/context/HouseholdContext';

const AVATAR_COLORS = ['#3ec7b9', '#008080', '#d2b48c', '#83d593', '#5a4343', '#7c9408'];
function avatarColor(id: number) { return AVATAR_COLORS[id % AVATAR_COLORS.length]; }

function MemberAvatar({ member, size = 32 }: { member: HouseholdMember; size?: number }) {
    const initial = (member.name || member.email || '?')[0].toUpperCase();
    return (
        <View style={[
            styles.avatar,
            { width: size, height: size, borderRadius: size / 2, backgroundColor: avatarColor(member.id) },
        ]}>
            <Text style={[styles.avatarText, { fontSize: size * 0.43 }]}>{initial}</Text>
        </View>
    );
}

export default function ShopFinalizeScreen() {
    const { focusedHousehold } = useHousehold();
    const insets = useSafeAreaInsets();

    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);

    const [myId, setMyId] = useState<number | null>(null);
    const [completedItems, setCompletedItems] = useState<ShoppingItem[]>([]);
    const [members, setMembers] = useState<HouseholdMember[]>([]);

    const [totalCost, setTotalCost] = useState('');
    const [personalPrices, setPersonalPrices] = useState<Record<number, string>>({});

    const [alertVisible, setAlertVisible] = useState(false);
    const [alertTitle, setAlertTitle] = useState('');
    const [alertMessage, setAlertMessage] = useState('');
    const showAlert = (title: string, message: string) => {
        setAlertTitle(title);
        setAlertMessage(message);
        setAlertVisible(true);
    };

    const load = useCallback(async () => {
        const token = await AsyncStorage.getItem('token');
        if (!token || !focusedHousehold) return;
        try {
            const [me, allItems, hh] = await Promise.all([
                api.verifyToken(token),
                shoppingApi.getItems(focusedHousehold.id, token),
                householdApi.getHousehold(focusedHousehold.id, token),
            ]);
            setMyId(me.user_id);
            setCompletedItems(allItems.filter(i => i.completed));
            setMembers(hh.members);
        } finally {
            setLoading(false);
        }
    }, [focusedHousehold]);

    useEffect(() => { load(); }, [load]);

    const allPersonalItems = completedItems.filter(i => i.is_personal);
    const otherPersonalItems = allPersonalItems.filter(
        i => myId !== null && i.added_by_user_id !== myId,
    );
    const householdItems = completedItems.filter(i => !i.is_personal);

    const parsedTotal = parseFloat(totalCost.replace(',', '.')) || 0;
    const allPersonalSum = allPersonalItems.reduce((sum, item) => {
        return sum + (parseFloat(personalPrices[item.id]?.replace(',', '.') || '0') || 0);
    }, 0);
    const householdAmount = Math.max(0, parsedTotal - allPersonalSum);
    const perPerson = members.length > 0 ? householdAmount / members.length : 0;

    const memberById = (id: number) => members.find(m => m.id === id);

    const handleSubmit = async () => {
        if (parsedTotal <= 0) {
            showAlert('Missing total', 'Please enter the total cost of the shopping trip.');
            return;
        }
        const missingPrice = allPersonalItems.find(
            item => !(parseFloat(personalPrices[item.id]?.replace(',', '.') || '0') > 0),
        );
        if (missingPrice) {
            showAlert('Missing price', `Please enter the price for "${missingPrice.name}".`);
            return;
        }
        if (allPersonalSum > parsedTotal + 0.005) {
            showAlert(
                'Prices exceed total',
                `The sum of personal items (€${allPersonalSum.toFixed(2)}) is more than the total (€${parsedTotal.toFixed(2)}). Please check the prices.`,
            );
            return;
        }
        const token = await AsyncStorage.getItem('token');
        if (!token || !focusedHousehold || myId === null) return;
        setSubmitting(true);
        try {
            const allMemberIds = members.map(m => m.id);

            if (householdAmount > 0.005) {
                const itemList = householdItems.map(i => i.name).join(', ');
                const description = itemList ? `Shopping: ${itemList}` : 'Shopping';
                await financeApi.logExpense(
                    focusedHousehold.id, myId, Math.round(householdAmount * 100) / 100,
                    description, allMemberIds, token,
                );
            }

            for (const item of otherPersonalItems) {
                const price = parseFloat(personalPrices[item.id]?.replace(',', '.') || '0') || 0;
                if (price > 0.005) {
                    const memberName = memberById(item.added_by_user_id)?.name
                        || `User #${item.added_by_user_id}`;
                    await financeApi.logExpense(
                        focusedHousehold.id, myId, Math.round(price * 100) / 100,
                        `${item.name} (${memberName})`, [item.added_by_user_id], token,
                    );
                }
            }

            await Promise.all(
                completedItems.map(i => shoppingApi.deleteItem(focusedHousehold.id, i.id, token)),
            );

            router.back();
        } catch (e: any) {
            showAlert('Error', e.message || 'Something went wrong.');
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) {
        return (
            <View style={styles.centered}>
                <ActivityIndicator size="large" color={Colors.tint_dark} />
            </View>
        );
    }

    return (
        <KeyboardAvoidingView
            style={styles.flex}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
            <ScrollView
                style={styles.screen}
                contentContainerStyle={[styles.content, { paddingTop: insets.top + 16 }]}
                keyboardShouldPersistTaps="handled"
            >
                {/* Header */}
                <View style={styles.headerRow}>
                    <TouchableOpacity
                        onPress={() => router.back()}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        activeOpacity={0.7}
                    >
                        <Ionicons name="arrow-back" size={24} color={Colors.text} />
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>Finalize Shopping</Text>
                    <View style={styles.headerSpacer} />
                </View>

                {/* Receipt photo placeholder */}
                <View style={styles.receiptPlaceholder}>
                    <Ionicons name="camera-outline" size={30} color={Colors.tabIconDefault} />
                    <Text style={styles.receiptText}>Snap the Receipt</Text>
                    <View style={styles.comingSoonBadge}>
                        <Text style={styles.comingSoonText}>Coming soon</Text>
                    </View>
                </View>

                {/* Total cost */}
                <View style={styles.card}>
                    <Text style={styles.cardLabel}>TOTAL COST</Text>
                    <View style={styles.totalInputRow}>
                        <Text style={styles.currencySymbol}>€</Text>
                        <TextInput
                            style={styles.totalInput}
                            placeholder="0.00"
                            placeholderTextColor={Colors.tabIconDefault}
                            value={totalCost}
                            onChangeText={setTotalCost}
                            keyboardType="decimal-pad"
                        />
                    </View>
                </View>

                {/* Personal items (mine + others') */}
                {allPersonalItems.length > 0 && (
                    <View style={styles.card}>
                        <Text style={styles.cardLabel}>PERSONAL ITEMS</Text>
                        <Text style={styles.cardSub}>Enter the price for each personal item</Text>
                        {allPersonalItems.map(item => {
                            const isMe = item.added_by_user_id === myId;
                            const member = isMe ? null : memberById(item.added_by_user_id);
                            return (
                                <View key={item.id} style={styles.personalRow}>
                                    {isMe
                                        ? (
                                            <View style={styles.meAvatar}>
                                                <Ionicons name="person" size={16} color={Colors.tint_dark} />
                                            </View>
                                        )
                                        : member && <MemberAvatar member={member} size={34} />
                                    }
                                    <View style={styles.personalInfo}>
                                        <Text style={styles.personalMemberName}>
                                            {isMe ? 'You' : (member?.name || member?.email || '?')}
                                        </Text>
                                        <Text style={styles.personalItemName}>{item.name}</Text>
                                    </View>
                                    <View style={styles.priceInputWrap}>
                                        <Text style={styles.currencySmall}>€</Text>
                                        <TextInput
                                            style={styles.priceInput}
                                            placeholder="0.00"
                                            placeholderTextColor={Colors.tabIconDefault}
                                            value={personalPrices[item.id] ?? ''}
                                            onChangeText={v =>
                                                setPersonalPrices(prev => ({ ...prev, [item.id]: v }))
                                            }
                                            keyboardType="decimal-pad"
                                        />
                                    </View>
                                </View>
                            );
                        })}
                    </View>
                )}

                {/* Household items */}
                {householdItems.length > 0 && (
                    <View style={styles.card}>
                        <Text style={styles.cardLabel}>HOUSEHOLD ITEMS</Text>
                        {householdItems.map(item => (
                            <View key={item.id} style={styles.householdRow}>
                                <View style={styles.householdIcon}>
                                    <Ionicons name="home-outline" size={13} color={Colors.tint_dark} />
                                </View>
                                <Text style={styles.householdItemName}>{item.name}</Text>
                            </View>
                        ))}
                        <View style={styles.splitSummary}>
                            <Text style={styles.splitLabel}>
                                Split among {members.length} member{members.length !== 1 ? 's' : ''}
                            </Text>
                            <Text style={styles.splitAmount}>
                                €{perPerson.toFixed(2)} each
                            </Text>
                        </View>
                    </View>
                )}

                {/* Submit */}
                <TouchableOpacity
                    style={[styles.submitBtn, (parsedTotal <= 0 || submitting) && { opacity: 0.5 }]}
                    onPress={handleSubmit}
                    disabled={parsedTotal <= 0 || submitting}
                    activeOpacity={0.85}
                >
                    {submitting
                        ? <ActivityIndicator color={Colors.background_light} />
                        : <Text style={styles.submitText}>Log Expense</Text>}
                </TouchableOpacity>

            </ScrollView>

            <AlertModal
                visible={alertVisible}
                title={alertTitle}
                message={alertMessage}
                onClose={() => setAlertVisible(false)}
            />
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    flex: { flex: 1 },
    screen: {
        flex: 1,
        backgroundColor: Colors.background_light,
    },
    content: {
        padding: 16,
        paddingBottom: 40,
        gap: 14,
    },
    centered: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: Colors.background_light,
    },
    // Header
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 4,
        marginBottom: 4,
    },
    headerTitle: {
        flex: 1,
        textAlign: 'center',
        fontFamily: Fonts.sifonn,
        fontSize: 20,
        color: Colors.text,
    },
    headerSpacer: { width: 24 },
    // Receipt placeholder
    receiptPlaceholder: {
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: Colors.background,
        borderRadius: 16,
        borderWidth: 1.5,
        borderColor: Colors.background_dark,
        borderStyle: 'dashed',
        paddingVertical: 28,
    },
    receiptText: {
        fontSize: 14,
        fontWeight: '600',
        color: Colors.tabIconDefault,
    },
    comingSoonBadge: {
        backgroundColor: Colors.background_dark,
        borderRadius: 20,
        paddingHorizontal: 10,
        paddingVertical: 3,
    },
    comingSoonText: {
        fontSize: 11,
        fontWeight: '600',
        color: Colors.tabIconDefault,
    },
    // Cards
    card: {
        backgroundColor: Colors.background,
        borderRadius: 16,
        padding: 16,
        gap: 10,
    },
    cardLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: Colors.tabIconDefault,
        textTransform: 'uppercase',
        letterSpacing: 0.9,
    },
    cardSub: {
        fontSize: 13,
        color: Colors.tabIconDefault,
        marginTop: -4,
    },
    // Total input
    totalInputRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: Colors.background_light,
        borderRadius: 12,
        paddingHorizontal: 14,
    },
    currencySymbol: {
        fontSize: 22,
        fontWeight: '700',
        color: Colors.text,
        marginRight: 4,
    },
    totalInput: {
        flex: 1,
        fontSize: 28,
        fontWeight: '700',
        color: Colors.text,
        paddingVertical: 12,
    },
    // Personal item rows
    meAvatar: {
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: Colors.background_light,
        borderWidth: 1.5,
        borderColor: Colors.tint_dark,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    personalRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: Colors.background_light,
        borderRadius: 12,
        padding: 10,
    },
    personalInfo: {
        flex: 1,
        gap: 2,
    },
    personalMemberName: {
        fontSize: 13,
        fontWeight: '700',
        color: Colors.text,
    },
    personalItemName: {
        fontSize: 12,
        color: Colors.tabIconDefault,
    },
    priceInputWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: Colors.background,
        borderRadius: 10,
        paddingHorizontal: 10,
        minWidth: 80,
    },
    currencySmall: {
        fontSize: 14,
        fontWeight: '600',
        color: Colors.tabIconDefault,
        marginRight: 3,
    },
    priceInput: {
        fontSize: 16,
        fontWeight: '600',
        color: Colors.text,
        paddingVertical: 8,
        minWidth: 50,
    },
    // Household item rows
    householdRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    householdIcon: {
        width: 28,
        height: 28,
        borderRadius: 8,
        backgroundColor: Colors.background_light,
        alignItems: 'center',
        justifyContent: 'center',
    },
    householdItemName: {
        fontSize: 14,
        fontWeight: '500',
        color: Colors.text,
    },
    splitSummary: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderTopWidth: 1,
        borderTopColor: Colors.background_dark,
        paddingTop: 10,
        marginTop: 2,
    },
    splitLabel: {
        fontSize: 13,
        color: Colors.tabIconDefault,
        fontWeight: '500',
    },
    splitAmount: {
        fontSize: 15,
        fontWeight: '700',
        color: Colors.tint_dark,
    },
    // Submit
    submitBtn: {
        backgroundColor: Colors.tint_dark,
        borderRadius: 14,
        paddingVertical: 16,
        alignItems: 'center',
        marginTop: 4,
    },
    submitText: {
        fontSize: 16,
        fontWeight: '700',
        color: Colors.background_light,
    },
    // Avatar
    avatar: {
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    avatarText: {
        fontWeight: '700',
        color: '#fff',
    },
});
