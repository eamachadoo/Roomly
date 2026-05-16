import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { Colors, Fonts } from '../../src/constants/theme';
import { AuthStyles } from '../../src/styles/AuthStyles';
import { Ionicons } from '@expo/vector-icons';
import AlertModal from '../../src/components/AlertModal';

export default function JoinHousehold() {
    const router = useRouter();
    const [code, setCode] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [alert, setAlert] = useState({ visible: false, title: '', message: '' });

    const handleRequestJoin = async () => {
        if (!code.trim()) {
            setAlert({ visible: true, title: 'Failed to Join', message: 'Please enter the household code' });
            return;
        }
        setIsLoading(true);
        try {
            // TODO: call your join household API with code
            router.replace('/(tabs)/home');
        } catch (err: any) {
            setAlert({ visible: true, title: 'Failed to join', message: err.message });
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
                <Text style={styles.title}>Join a Household</Text>
            </View>

            <View style={styles.body}>
                <View style={AuthStyles.inputGroup}>
                    <Text style={AuthStyles.label}>Household Code</Text>
                    <TextInput
                        style={AuthStyles.input}
                        placeholder="Enter code..."
                        value={code}
                        onChangeText={setCode}
                        autoCapitalize="characters"
                        autoCorrect={false}
                        maxLength={20}
                    />
                </View>

                <View style={AuthStyles.blankSeperator} />

                <TouchableOpacity
                    style={AuthStyles.loginButton}
                    onPress={handleRequestJoin}
                    activeOpacity={0.8}
                    disabled={isLoading}
                >
                    {isLoading
                        ? <ActivityIndicator color="#fff" />
                        : <Text style={AuthStyles.loginButtonText}>Join</Text>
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