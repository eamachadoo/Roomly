// src/components/AlertModal.tsx
import React from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors } from '../constants/theme';

interface AlertModalProps {
    visible: boolean;
    title: string;
    message: string;
    onClose: () => void;
    onConfirm?: () => void;
    confirmLabel?: string;
    confirmDanger?: boolean;
}

export default function AlertModal({ visible, title, message, onClose, onConfirm, confirmLabel = 'Confirm', confirmDanger = false }: AlertModalProps) {
    return (
        <Modal
            transparent
            animationType="fade"
            visible={visible}
            onRequestClose={onClose}
            statusBarTranslucent
        >
            <View style={styles.overlay}>
                <View style={styles.box}>
                    <Text style={styles.title}>{title}</Text>
                    <Text style={styles.message}>{message}</Text>
                    {onConfirm ? (
                        <View style={styles.buttonRow}>
                            <TouchableOpacity style={styles.cancelButton} onPress={onClose}>
                                <Text style={styles.cancelButtonText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.button, styles.buttonFlex, confirmDanger && styles.buttonDanger]}
                                onPress={() => { onConfirm(); onClose(); }}
                            >
                                <Text style={styles.buttonText}>{confirmLabel}</Text>
                            </TouchableOpacity>
                        </View>
                    ) : (
                        <TouchableOpacity style={styles.button} onPress={onClose}>
                            <Text style={styles.buttonText}>OK</Text>
                        </TouchableOpacity>
                    )}
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    box: {
        width: '80%',
        backgroundColor: Colors.background_light,
        borderRadius: 16,
        padding: 24,
        alignItems: 'center',
        gap: 12,
    },
    title: {
        fontSize: 18,
        fontWeight: '700',
        color: Colors.error,
    },
    message: {
        fontSize: 14,
        color: Colors.text,
        textAlign: 'center',
    },
    buttonRow: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 8,
        width: '100%',
    },
    cancelButton: {
        flex: 1,
        paddingVertical: 10,
        backgroundColor: Colors.background_dark,
        borderRadius: 8,
        alignItems: 'center',
    },
    cancelButtonText: {
        color: Colors.tabIconDefault,
        fontWeight: '600',
    },
    button: {
        width: '100%',
        marginTop: 8,
        paddingVertical: 10,
        paddingHorizontal: 32,
        backgroundColor: Colors.tint_dark,
        borderRadius: 8,
        alignItems: 'center',
    },
    buttonFlex: {
        flex: 1,
        width: undefined,
        marginTop: 0,
    },
    buttonDanger: {
        backgroundColor: Colors.error,
    },
    buttonText: {
        color: '#fff',
        fontWeight: '600',
    },
});