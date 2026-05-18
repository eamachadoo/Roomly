import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Colors, Fonts } from '../src/constants/theme';
import AlertModal from '../src/components/AlertModal';
import { AuthStyles } from '../src/styles/AuthStyles';
import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';

export default function ProfileScreen() {
    const router = useRouter();
    const [alert, setAlert] = useState({ visible: false, title: '', message: '' });


    return (
        <View style={styles.container}>
            {/* Profile Avatar Placeholder */}
            <View style={styles.avatarContainer}>
                <Ionicons name="person-circle" size={150} color={Colors.tint_dark} />
                <Text style={styles.userName}>John Doe</Text>
                <Text style={styles.userEmail}>john.doe@example.com</Text>
            </View>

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
    },
    avatarContainer: {
        alignItems: 'center',
        marginVertical: 30,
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
    menuContainer: {
        backgroundColor: '#ffffff',
        borderRadius: 16,
        paddingVertical: 8,
        paddingHorizontal: 16,
        marginBottom: 30,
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