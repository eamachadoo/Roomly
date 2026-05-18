import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { Colors, Fonts } from '../../src/constants/theme';
import { AuthStyles } from '../../src/styles/AuthStyles';
import { Ionicons } from '@expo/vector-icons';
import AlertModal from '../../src/components/AlertModal';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { householdApi } from '../../src/api/household';
import { useHousehold } from '../../src/context/HouseholdContext';
import { useAuth } from '../../src/context/AuthContext';

export default function CreateHousehold() {
    const router = useRouter();
    const { setFocusedHousehold } = useHousehold();
    const { setAuthState } = useAuth();
    const [name, setName] = useState('');
    const [houseType] = useState('Apartment');
    const [groceries] = useState(true);
    const [chores] = useState(true);
    const [debts] = useState(true);

    const [isLoading, setIsLoading] = useState(false);
    const [alert, setAlert] = useState({ visible: false, title: '', message: '' });

    const handleCreate = async () => {
        if (!name.trim()) {
            setAlert({ visible: true, title: 'Failed to Create', message: 'Please enter a household name.' });
            return;
        }
        const token = await AsyncStorage.getItem('token');
        if (!token) {
            router.replace('/(auth)/login');
            return;
        }

        setIsLoading(true);
        try {
            const { household } = await householdApi.createHousehold(name, houseType, groceries, chores, debts, token);
            await AsyncStorage.setItem('focused_household_id', String(household.id));
            setFocusedHousehold(household);
            setAuthState({ hasHousehold: true });
            router.replace('/(tabs)/home');
        } catch (err: any) {
            setAlert({ visible: true, title: 'Failed to Create', message: err.message });
        } finally {
            setIsLoading(false);
        }
    };



    return (
        <View style={styles.container}>
            <View style={styles.topSection}>
                <TouchableOpacity style={styles.backButton} onPress={() => router.back()} activeOpacity={0.8}>
                    <Ionicons name="chevron-back" size={25} color={Colors.background_light} />
                </TouchableOpacity>
                <Text style={styles.title}>Create a Household</Text>
            </View>

            <View style={styles.body}>
                <View style={AuthStyles.inputGroup}>
                    <Text style={AuthStyles.label}>Household Name</Text>
                    <TextInput
                        style={AuthStyles.input}
                        placeholder="..."
                        value={name}
                        onChangeText={setName}
                        autoCorrect={false}
                        maxLength={50}
                    />
                </View>

                {/* more inputs will go here */}

                <View style={AuthStyles.blankSeperator} />

                <TouchableOpacity
                    style={AuthStyles.loginButton}
                    onPress={handleCreate}
                    activeOpacity={0.8}
                    disabled={isLoading}
                >
                    {isLoading
                        ? <ActivityIndicator color="#fff" />
                        : <Text style={AuthStyles.loginButtonText}>Create</Text>
                    }
                </TouchableOpacity>
            </View>

            <View style={styles.bottomSpacer} />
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
        flexDirection: 'column',
        backgroundColor: Colors.background,
    },
    topSection: {
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: Colors.tint_dark,
        padding: 10,
        paddingTop: 30,
    },
    backButton: {
        position: 'absolute',
        left: 20,
        bottom: 13,
        zIndex: 10,
    },
    title: {
        fontSize: 25,
        color: Colors.background_light,
        fontFamily: Fonts.sifonn,
        textAlign: 'center',
    },
    body: {
        flex: 1,
        width: '100%',
        padding: 40,
        marginTop: 20,
        justifyContent: 'center',
        alignItems: 'center',
    },
    bottomSpacer: {
        flex: 0.15,
    },
});