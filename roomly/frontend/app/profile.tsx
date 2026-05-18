import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Colors, Fonts } from '../src/constants/theme';
import AlertModal from '../src/components/AlertModal';
import { AuthStyles } from '../src/styles/AuthStyles';
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { User, api } from '../src/api/auth';

export default function ProfileScreen() {
    const router = useRouter();
    const [alert, setAlert] = useState({ visible: false, title: '', message: '' });
    const [user, setUser] = useState<User | null>(null);

    useEffect(() => {
        const loadUser = async () => {
            const stored = await AsyncStorage.getItem('user');
            const token = await AsyncStorage.getItem('token');
            if (stored) setUser(JSON.parse(stored));
            if (token) {
                try {
                    const me = await api.verifyToken(token);
                    setUser(prev => prev ? { ...prev, name: me.name, email: me.email } : null);
                } catch {}
            }
        };
        loadUser();
    }, []);

    return (
        <View style={styles.container}>
            <View style={styles.titleContainer}>
                <TouchableOpacity
                    style={styles.backButton}
                    onPress={() => router.back()}
                    activeOpacity={0.7}
                >
                    <Ionicons name="chevron-back" size={28} color={Colors.tint_dark} />
                </TouchableOpacity>
                <Text style={AuthStyles.title}>Profile</Text>
                <View style={styles.rightSpacer} />
            </View>
            <View style={AuthStyles.blankSeperator} />
            <View style={AuthStyles.lineSeperator} />
            <View style={AuthStyles.blankSeperator} />
            <View style={styles.avatarContainer}>
                <Ionicons name="person-circle" size={150} color={Colors.tint_dark} />
                <Text style={styles.userName}>{user?.name || '—'}</Text>
                <Text style={styles.userEmail}>{user?.email || '—'}</Text>

                {!!user?.phone && (
                    <View style={styles.phoneContainer}>
                        <Ionicons name="call-outline" size={14} color={Colors.tabIconDefault} style={styles.phoneIcon} />
                        <Text style={styles.userPhone}>{user.phone}</Text>
                    </View>
                )}
            </View>

            <View style={AuthStyles.blankSeperator} />
            <View style={AuthStyles.blankSeperator} />

            {/* Account Options List */}
            <View style={styles.menuContainer}>
                <TouchableOpacity style={styles.menuItem}>
                    <Ionicons name="create-outline" size={22} color={Colors.text} />
                    <Text style={styles.menuText}>Edit Account</Text>
                    <Ionicons name="chevron-forward" size={18} color={Colors.icon} />
                </TouchableOpacity>
                <TouchableOpacity style={styles.menuItem}>
                    <Ionicons name="settings-outline" size={22} color={Colors.text} />
                    <Text style={styles.menuText}>Account Settings</Text>
                    <Ionicons name="chevron-forward" size={18} color={Colors.icon} />
                </TouchableOpacity>
            </View>

            <View style={AuthStyles.blankSeperator} />
            <View style={AuthStyles.blankSeperator} />

            <AlertModal
                visible={alert.visible}
                title={alert.title}
                message={alert.message}
                onClose={() => setAlert({ ...alert, visible: false })}
            />
        </View>
    );
}


const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: Colors.background_light,
        paddingHorizontal: 24,
        justifyContent: 'center',
        alignItems: 'center',
    },
    titleContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        width: '100%',
    },
    backButton: {
        padding: 4,
    },
    rightSpacer: {
        width: 36,
    },
    avatarContainer: {
        alignItems: 'center',
    },
    userName: {
        fontFamily: Fonts.sifonn,
        fontSize: 24,
        fontWeight: 'bold',
        color: Colors.text,
        marginTop: 10,
    },
    userEmail: {
        fontSize: 14,
        color: Colors.tabIconDefault,
        marginTop: 4,
    },
    phoneContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 4,
    },
    phoneIcon: {
        marginRight: 4,
    },
    userPhone: {
        fontSize: 14,
        color: Colors.tabIconDefault,
    },
    menuContainer: {
        backgroundColor: '#ffffff',
        width: '100%',
        borderRadius: 16,
        paddingVertical: 8,
        paddingHorizontal: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 6,
        elevation: 2,
    },
    menuItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9',
    },
    menuText: {
        flex: 1,
        fontSize: 16,
        color: Colors.text,
        marginLeft: 12,
    },
});