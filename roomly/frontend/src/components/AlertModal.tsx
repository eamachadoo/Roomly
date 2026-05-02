// src/components/AlertModal.tsx
import React from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors } from '../constants/theme';

interface AlertModalProps {
    visible: boolean;
    title: string;
    message: string;
    onClose: () => void;
}

export default function AlertModal({ visible, title, message, onClose }: AlertModalProps) {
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
                    <TouchableOpacity style={styles.button} onPress={onClose}>
                        <Text style={styles.buttonText}>OK</Text>
                    </TouchableOpacity>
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
    button: {
        marginTop: 8,
        paddingVertical: 10,
        paddingHorizontal: 32,
        backgroundColor: Colors.tint_dark,
        borderRadius: 8,
    },
    buttonText: {
        color: '#fff',
        fontWeight: '600',
    },
});