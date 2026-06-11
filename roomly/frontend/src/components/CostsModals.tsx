import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { HouseholdMember } from '../api/household';
import { Colors } from '../constants/theme';

interface AddExpenseModalProps {
    visible: boolean;
    members: HouseholdMember[];
    currentUserId: number | null;
    submitting: boolean;
    onClose: () => void;
    onSubmit: (description: string, amount: number, userIds: number[]) => void;
}

export function AddExpenseModal({
    visible,
    members,
    currentUserId,
    submitting,
    onClose,
    onSubmit,
}: AddExpenseModalProps) {
    const [description, setDescription] = useState('');
    const [amount, setAmount] = useState('');
    const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
    const [error, setError] = useState('');

    useEffect(() => {
        if (!visible) return;
        setDescription('');
        setAmount('');
        setSelectedIds(new Set(members.map(member => member.id)));
        setError('');
    }, [visible, members]);

    const toggleMember = (userId: number) => {
        setSelectedIds(previous => {
            const next = new Set(previous);
            if (next.has(userId)) next.delete(userId);
            else next.add(userId);
            return next;
        });
    };

    const submit = () => {
        const parsedAmount = Number(amount.replace(',', '.'));
        if (!description.trim()) {
            setError('Add a short description.');
            return;
        }
        if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
            setError('Enter a valid amount.');
            return;
        }
        if (selectedIds.size === 0) {
            setError('Select at least one person.');
            return;
        }
        setError('');
        onSubmit(description.trim(), parsedAmount, Array.from(selectedIds));
    };

    return (
        <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
            <KeyboardAvoidingView
                style={styles.overlay}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <View style={styles.sheet}>
                    <View style={styles.header}>
                        <Text style={styles.title}>New expense</Text>
                        <TouchableOpacity
                            style={styles.iconButton}
                            onPress={onClose}
                            disabled={submitting}
                            accessibilityRole="button"
                            accessibilityLabel="Close"
                        >
                            <Ionicons name="close" size={22} color={Colors.text} />
                        </TouchableOpacity>
                    </View>

                    <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                        <Text style={styles.label}>Description</Text>
                        <TextInput
                            style={styles.input}
                            value={description}
                            onChangeText={setDescription}
                            placeholder="What was it for?"
                            placeholderTextColor={Colors.tabIconDefault}
                            maxLength={120}
                            autoFocus
                        />

                        <Text style={styles.label}>Total</Text>
                        <View style={styles.amountInput}>
                            <Text style={styles.currency}>EUR</Text>
                            <TextInput
                                style={styles.amountTextInput}
                                value={amount}
                                onChangeText={text => setAmount(text.replace(/[^\d.,]/g, ''))}
                                placeholder="0.00"
                                placeholderTextColor={Colors.tabIconDefault}
                                keyboardType="decimal-pad"
                                maxLength={12}
                            />
                        </View>

                        <View style={styles.splitHeader}>
                            <Text style={styles.label}>Split between</Text>
                            <Text style={styles.splitCount}>{selectedIds.size} selected</Text>
                        </View>
                        <View style={styles.memberList}>
                            {members.map(member => {
                                const selected = selectedIds.has(member.id);
                                const name = member.id === currentUserId
                                    ? `${member.name || member.email} (you)`
                                    : member.name || member.email;
                                return (
                                    <TouchableOpacity
                                        key={member.id}
                                        style={styles.memberRow}
                                        onPress={() => toggleMember(member.id)}
                                        activeOpacity={0.7}
                                    >
                                        <View style={[styles.checkbox, selected && styles.checkboxSelected]}>
                                            {selected && <Ionicons name="checkmark" size={16} color="#fff" />}
                                        </View>
                                        <Text style={styles.memberName} numberOfLines={1}>{name}</Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        {!!error && <Text style={styles.error}>{error}</Text>}
                    </ScrollView>

                    <TouchableOpacity
                        style={[styles.primaryButton, submitting && styles.disabled]}
                        onPress={submit}
                        disabled={submitting}
                    >
                        {submitting ? (
                            <ActivityIndicator size="small" color="#fff" />
                        ) : (
                            <>
                                <Ionicons name="add" size={19} color="#fff" />
                                <Text style={styles.primaryButtonText}>Add expense</Text>
                            </>
                        )}
                    </TouchableOpacity>
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
}

interface RentAmountModalProps {
    visible: boolean;
    currentAmount: number;
    submitting: boolean;
    onClose: () => void;
    onSubmit: (amount: number) => void;
}

export function RentAmountModal({
    visible,
    currentAmount,
    submitting,
    onClose,
    onSubmit,
}: RentAmountModalProps) {
    const [amount, setAmount] = useState('');
    const [error, setError] = useState('');

    useEffect(() => {
        if (!visible) return;
        setAmount(currentAmount > 0 ? currentAmount.toFixed(2) : '');
        setError('');
    }, [visible, currentAmount]);

    const submit = () => {
        const parsedAmount = Number(amount.replace(',', '.'));
        if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
            setError('Enter a valid monthly rent.');
            return;
        }
        setError('');
        onSubmit(parsedAmount);
    };

    return (
        <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
            <KeyboardAvoidingView
                style={[styles.overlay, styles.centeredOverlay]}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <View style={styles.dialog}>
                    <View style={styles.header}>
                        <Text style={styles.title}>Set monthly rent</Text>
                        <TouchableOpacity
                            style={styles.iconButton}
                            onPress={onClose}
                            disabled={submitting}
                            accessibilityRole="button"
                            accessibilityLabel="Close"
                        >
                            <Ionicons name="close" size={22} color={Colors.text} />
                        </TouchableOpacity>
                    </View>
                    <Text style={styles.helper}>The total is divided equally across current household members.</Text>
                    <View style={styles.amountInput}>
                        <Text style={styles.currency}>EUR</Text>
                        <TextInput
                            style={styles.amountTextInput}
                            value={amount}
                            onChangeText={text => setAmount(text.replace(/[^\d.,]/g, ''))}
                            placeholder="0.00"
                            placeholderTextColor={Colors.tabIconDefault}
                            keyboardType="decimal-pad"
                            autoFocus
                        />
                    </View>
                    {!!error && <Text style={styles.error}>{error}</Text>}
                    <TouchableOpacity
                        style={[styles.primaryButton, submitting && styles.disabled]}
                        onPress={submit}
                        disabled={submitting}
                    >
                        {submitting
                            ? <ActivityIndicator size="small" color="#fff" />
                            : <Text style={styles.primaryButtonText}>Save rent</Text>}
                    </TouchableOpacity>
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        justifyContent: 'flex-end',
        backgroundColor: 'rgba(0,0,0,0.45)',
    },
    centeredOverlay: {
        justifyContent: 'center',
        paddingHorizontal: 20,
    },
    sheet: {
        maxHeight: '88%',
        backgroundColor: Colors.background_light,
        borderTopLeftRadius: 18,
        borderTopRightRadius: 18,
        padding: 20,
        paddingBottom: 28,
        gap: 16,
    },
    dialog: {
        width: '100%',
        maxWidth: 440,
        alignSelf: 'center',
        backgroundColor: Colors.background_light,
        borderRadius: 8,
        padding: 20,
        gap: 14,
    },
    header: {
        minHeight: 36,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    title: {
        fontSize: 19,
        fontWeight: '700',
        color: Colors.text,
    },
    iconButton: {
        width: 36,
        height: 36,
        alignItems: 'center',
        justifyContent: 'center',
    },
    label: {
        marginTop: 14,
        marginBottom: 7,
        fontSize: 12,
        fontWeight: '700',
        color: Colors.tabIconDefault,
        textTransform: 'uppercase',
    },
    input: {
        minHeight: 48,
        borderWidth: 1,
        borderColor: Colors.background_dark,
        borderRadius: 8,
        paddingHorizontal: 13,
        fontSize: 15,
        color: Colors.text,
        backgroundColor: Colors.background,
    },
    amountInput: {
        height: 50,
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: Colors.background_dark,
        borderRadius: 8,
        backgroundColor: Colors.background,
        overflow: 'hidden',
    },
    currency: {
        height: '100%',
        paddingHorizontal: 13,
        textAlignVertical: 'center',
        fontSize: 12,
        fontWeight: '700',
        color: Colors.tint_dark,
        backgroundColor: Colors.background_dark,
    },
    amountTextInput: {
        flex: 1,
        height: '100%',
        paddingHorizontal: 13,
        fontSize: 17,
        color: Colors.text,
    },
    splitHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    splitCount: {
        marginTop: 14,
        marginBottom: 7,
        fontSize: 12,
        color: Colors.tabIconDefault,
    },
    memberList: {
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: Colors.background_dark,
    },
    memberRow: {
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: Colors.background_dark,
    },
    checkbox: {
        width: 22,
        height: 22,
        borderRadius: 4,
        borderWidth: 1.5,
        borderColor: Colors.tabIconDefault,
        alignItems: 'center',
        justifyContent: 'center',
    },
    checkboxSelected: {
        borderColor: Colors.tint_dark,
        backgroundColor: Colors.tint_dark,
    },
    memberName: {
        flex: 1,
        fontSize: 14,
        color: Colors.text,
    },
    helper: {
        fontSize: 13,
        lineHeight: 19,
        color: Colors.tabIconDefault,
    },
    error: {
        marginTop: 10,
        fontSize: 13,
        color: Colors.error,
    },
    primaryButton: {
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        borderRadius: 8,
        backgroundColor: Colors.tint_dark,
    },
    primaryButtonText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#fff',
    },
    disabled: {
        opacity: 0.6,
    },
});
