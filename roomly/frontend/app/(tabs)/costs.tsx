import React from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts } from '../../src/constants/theme';

// ── stubs ─────────────────────────────────────────────────────────────────────

const STUB_RENT = {
    total: 1200,
    yourShare: 400,
    dueDay: 1,
    isPaid: false,
    members: 3,
};

// ─── main screen ─────────────────────────────────────────────────────────────

export default function CostsScreen() {
    const dueLabel = `${STUB_RENT.dueDay}${ordinal(STUB_RENT.dueDay)} of each month`;

    return (
        <ScrollView style={styles.screen} contentContainerStyle={styles.content}>

            {/* ── Header ── */}
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Costs</Text>
                <Text style={styles.headerSub}>Track rent and shared expenses</Text>
            </View>

            {/* ── Rent card ── */}
            <View style={styles.rentCard}>
                <View style={styles.rentTop}>
                    <View style={styles.rentIconWrap}>
                        <Ionicons name="home" size={22} color={Colors.tint_dark} />
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.rentLabel}>Monthly Rent</Text>
                        <Text style={styles.rentTotal}>€{STUB_RENT.total.toLocaleString()}</Text>
                    </View>
                    <View style={[styles.statusBadge, STUB_RENT.isPaid && styles.statusBadgePaid]}>
                        <Text style={[styles.statusText, STUB_RENT.isPaid && styles.statusTextPaid]}>
                            {STUB_RENT.isPaid ? 'Paid' : 'Unpaid'}
                        </Text>
                    </View>
                </View>

                <View style={styles.divider} />

                <View style={styles.rentRow}>
                    <View style={styles.rentRowLeft}>
                        <Ionicons name="person-outline" size={15} color={Colors.tabIconDefault} />
                        <Text style={styles.rentRowLabel}>Your share</Text>
                    </View>
                    <Text style={styles.rentRowValue}>€{STUB_RENT.yourShare.toLocaleString()}</Text>
                </View>

                <View style={styles.rentRow}>
                    <View style={styles.rentRowLeft}>
                        <Ionicons name="people-outline" size={15} color={Colors.tabIconDefault} />
                        <Text style={styles.rentRowLabel}>Split between</Text>
                    </View>
                    <Text style={styles.rentRowValue}>{STUB_RENT.members} people</Text>
                </View>

                <View style={styles.rentRow}>
                    <View style={styles.rentRowLeft}>
                        <Ionicons name="calendar-outline" size={15} color={Colors.tabIconDefault} />
                        <Text style={styles.rentRowLabel}>Due date</Text>
                    </View>
                    <Text style={styles.rentRowValue}>{dueLabel}</Text>
                </View>
            </View>

        </ScrollView>
    );
}

function ordinal(n: number): string {
    if (n >= 11 && n <= 13) return 'th';
    switch (n % 10) {
        case 1: return 'st';
        case 2: return 'nd';
        case 3: return 'rd';
        default: return 'th';
    }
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
    // Header
    header: {
        paddingHorizontal: 4,
        paddingVertical: 4,
        gap: 4,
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
    // Rent card
    rentCard: {
        backgroundColor: Colors.background,
        borderRadius: 16,
        padding: 16,
        gap: 12,
    },
    rentTop: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    rentIconWrap: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: Colors.background_light,
        alignItems: 'center',
        justifyContent: 'center',
    },
    rentLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: Colors.tabIconDefault,
        textTransform: 'uppercase',
        letterSpacing: 0.6,
    },
    rentTotal: {
        fontFamily: Fonts.sifonn,
        fontSize: 28,
        color: Colors.text,
        marginTop: 2,
    },
    statusBadge: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 20,
        backgroundColor: '#f5d0d0',
        alignSelf: 'flex-start',
    },
    statusBadgePaid: {
        backgroundColor: '#d0f0da',
    },
    statusText: {
        fontSize: 12,
        fontWeight: '700',
        color: Colors.error,
    },
    statusTextPaid: {
        color: Colors.success,
    },
    divider: {
        height: 1,
        backgroundColor: Colors.background_dark,
    },
    rentRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    rentRowLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    rentRowLabel: {
        fontSize: 14,
        color: Colors.tabIconDefault,
        fontWeight: '500',
    },
    rentRowValue: {
        fontSize: 14,
        fontWeight: '700',
        color: Colors.text,
    },
});
