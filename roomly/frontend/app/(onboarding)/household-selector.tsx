import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Colors, Fonts } from '../../src/constants/theme';

export default function HouseSelector() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { from } = useLocalSearchParams<{ from?: string }>();
    const title = from === 'switcher' ? 'Add a Household' : 'Welcome to Roomly!';

    return (
        <View style={styles.container}>
            <View style={[styles.topSection, { paddingTop: insets.top + 10 }]}>
                <Text style={styles.title}>{title}</Text>
            </View>
            <View style={styles.buttonSection}>
                <TouchableOpacity
                    style={styles.button}
                    activeOpacity={0.8}
                    onPress={() => router.push('/(onboarding)/join-household')}
                >
                    <Text style={styles.buttonText}>Join a Household</Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={styles.button}
                    activeOpacity={0.8}
                    onPress={() => router.push('/(onboarding)/create-household')}
                >
                    <Text style={styles.buttonText}>Create a Household</Text>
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
        backgroundColor: Colors.background_light,
    },
    topSection: {
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: Colors.tint_dark,
        padding: 10,
    },
    title: {
        fontSize: 25,
        color: Colors.background_light, 
        fontFamily: Fonts.sifonn,
        textAlign: 'center',
    },
    buttonSection: {
        flex: 1,
        width: '100%',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 50,
        padding: 40,
    },
    button: {
        width: '100%',
        height: 65,
        backgroundColor: Colors.tint_dark,
        borderRadius: 20,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3,
    },
    buttonText: {
        color: Colors.background_light,
        fontSize: 22,
        fontFamily: Fonts.sifonn,
        textAlign: 'center',
    },
    bottomSpacer: {
        flex: 0.12,
    },
});