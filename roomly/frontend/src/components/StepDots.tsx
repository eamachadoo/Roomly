import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Colors } from '../constants/theme';

interface Props {
    total: number;
    current: number; // 1-based
}

export default function StepDots({ total, current }: Props) {
    return (
        <View style={styles.row}>
            {Array.from({ length: total }, (_, i) => (
                <View
                    key={i}
                    style={[styles.dot, i + 1 === current ? styles.dotActive : styles.dotInactive]}
                />
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 8,
        marginTop: 16,
    },
    dot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    dotActive: {
        backgroundColor: Colors.tint_dark,
        width: 22,
    },
    dotInactive: {
        backgroundColor: Colors.icon,
    },
});
