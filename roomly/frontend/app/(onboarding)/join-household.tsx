import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator, Alert, } from 'react-native';
import { useRouter } from 'expo-router';
import { Colors, Fonts } from '../../src/constants/theme';
import { AuthStyles } from '../../src/styles/AuthStyles';

export default function JoinHousehold() {
    const router = useRouter();
    const [code, setCode] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    const handleRequestJoin = async () => {
        if (!code.trim()) {
            Alert.alert('Error', 'Please enter a household code.');
            return;
        }
        setIsLoading(true);
        try {
            // TODO: call your join household API with code
            router.replace('/(tabs)/home');
        } catch (err: any) {
            Alert.alert('Failed to Join', err.message);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <View style={styles.container}>
            <View style={styles.topSection}>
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
        flex: 0.12,
    },
});