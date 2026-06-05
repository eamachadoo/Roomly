// src/components/AlertModal.tsx
import React from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, Image, ImageSourcePropType } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/theme';
import { getFriendlyErrorMessage } from '../utils/errorMessages';

interface AlertModalProps {
    visible: boolean;
    title: string;
    message: string;
    onClose: () => void;
    onConfirm?: () => void;
    confirmLabel?: string;
    confirmDanger?: boolean;
    logo?: ImageSourcePropType;
    confirmLogo?: ImageSourcePropType;
    confirmColor?: string;
    closeX?: boolean;
}

export default function AlertModal({ visible, title, message, onClose, onConfirm, confirmLabel = 'Confirm', confirmDanger = false, logo, confirmLogo, confirmColor, closeX = false }: AlertModalProps) {
    const displayMessage = getFriendlyErrorMessage(message);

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
                    {closeX && (
                        <TouchableOpacity style={styles.closeBtn} onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                            <Ionicons name="close" size={20} color={Colors.tabIconDefault} />
                        </TouchableOpacity>
                    )}
                    {logo && <Image source={logo} style={styles.logo} resizeMode="contain" />}
                    <Text style={styles.title}>{title}</Text>
                    <Text style={styles.message}>{displayMessage}</Text>
                    {onConfirm ? (
                        closeX ? (
                            <TouchableOpacity
                                style={[styles.button, confirmDanger && styles.buttonDanger, confirmColor ? { backgroundColor: confirmColor } : null]}
                                onPress={() => { onConfirm(); onClose(); }}
                            >
                                {confirmLogo ? (
                                    <View style={styles.confirmLogoRow}>
                                        <Text style={styles.buttonText}>{confirmLabel}</Text>
                                        <Image source={confirmLogo} style={styles.confirmLogoImg} resizeMode="contain" />
                                    </View>
                                ) : (
                                    <Text style={styles.buttonText}>{confirmLabel}</Text>
                                )}
                            </TouchableOpacity>
                        ) : (
                            <View style={styles.buttonRow}>
                                <TouchableOpacity style={styles.cancelButton} onPress={onClose}>
                                    <Text style={styles.cancelButtonText}>Cancel</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.button, styles.buttonFlex, confirmDanger && styles.buttonDanger, confirmColor ? { backgroundColor: confirmColor } : null]}
                                    onPress={() => { onConfirm(); onClose(); }}
                                >
                                    {confirmLogo ? (
                                        <View style={styles.confirmLogoRow}>
                                            <Text style={styles.buttonText}>{confirmLabel}</Text>
                                            <Image source={confirmLogo} style={styles.confirmLogoImg} resizeMode="contain" />
                                        </View>
                                    ) : (
                                        <Text style={styles.buttonText}>{confirmLabel}</Text>
                                    )}
                                </TouchableOpacity>
                            </View>
                        )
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
    closeBtn: {
        position: 'absolute',
        top: 12,
        right: 12,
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
    logo: {
        width: 160,
        height: 55,
        marginBottom: 4,
    },
    confirmLogoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    confirmLogoImg: {
        width: 56,
        height: 19,
    },
});
