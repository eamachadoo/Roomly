import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Colors, Fonts } from '../../src/constants/theme';
import { AuthStyles } from '../../src/styles/AuthStyles';
import AlertModal from '../../src/components/AlertModal';

export default function PersonalizeScreen() {
    const router = useRouter();
    const [name, setName] = useState('');
    const [alert, setAlert] = useState({ visible: false, title: '', message: '' });

    const handleContinue = () => {
        // Simple validation check before saving
        if (!name.trim()) {
            setAlert({
                visible: true,
                title: 'Name Required',
                message: 'Please enter your name to personalize your account profile.',
            });
            return;
        }

        console.log('Saving profile name:', name);
        
        // Success! Proceed to the main dashboard flow
        // (You can replace this route later if you have a household creation screen next!)
        router.replace('/(tabs)/home');
    };

    return (
        <View style={styles.container}>
            {/* Header Text */}
            <Text style={AuthStyles.title}>Personalize Profile</Text>
            <Text style={styles.subtitle}>Let’s set up your profile identity before jumping into your household tracker.</Text>

            <View style={AuthStyles.blankSeperator} />
            <View style={AuthStyles.lineSeperator} />
            <View style={AuthStyles.blankSeperator} />

            {/* Avatar Section (Placeholder layout set up for future image selection updates) */}
            <View style={styles.avatarWrapper}>
                <View style={styles.avatarContainer}>
                    <Ionicons name="person" size={75} color={Colors.background_light} />
                    
                    {/* Visual Hint for future photo selector functionality */}
                    <View style={styles.cameraBadge}>
                        <Ionicons name="camera" size={16} color="#ffffff" />
                    </View>
                </View>
                <Text style={styles.avatarLabel}>Profile Photo</Text>
            </View>

            <View style={AuthStyles.blankSeperator} />

            {/* Form Input Section */}
            <View style={styles.formContainer}>
                <Text style={styles.inputLabel}>Your Full Name</Text>
                <TextInput
                    style={styles.textInput}
                    placeholder="Enter your name"
                    placeholderTextColor={Colors.tabIconDefault}
                    value={name}
                    onChangeText={setName}
                    autoCapitalize="words"
                    autoCorrect={false}
                />
            </View>

            <View style={AuthStyles.blankSeperator} />
            <View style={AuthStyles.blankSeperator} />

            {/* Action Continue Button */}
            <TouchableOpacity 
                style={[styles.continueButton, !name.trim() && styles.continueButtonDisabled]} 
                onPress={handleContinue}
                activeOpacity={0.8}
            >
                <Text style={styles.continueButtonText}>Save & Continue</Text>
                <Ionicons name="arrow-forward" size={18} color="#ffffff" style={styles.buttonIcon} />
            </TouchableOpacity>

            {/* Validation Feedback Modal */}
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
    },
    subtitle: {
        fontSize: 15,
        color: Colors.tabIconDefault,
        textAlign: 'center',
        marginTop: 8,
        lineHeight: 22,
        paddingHorizontal: 12,
    },
    avatarWrapper: {
        alignItems: 'center',
        marginVertical: 10,
    },
    avatarContainer: {
        width: 130,
        height: 130,
        borderRadius: 65,
        backgroundColor: Colors.tint_dark,
        justifyContent: 'center',
        alignItems: 'center',
        position: 'relative',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 6,
        elevation: 3,
    },
    cameraBadge: {
        position: 'absolute',
        bottom: 2,
        right: 2,
        backgroundColor: Colors.text, // Subtle contrast to highlight the button badge
        width: 34,
        height: 34,
        borderRadius: 17,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 3,
        borderColor: Colors.background_light,
    },
    avatarLabel: {
        marginTop: 12,
        fontSize: 14,
        fontWeight: '600',
        color: Colors.text,
    },
    formContainer: {
        width: '100%',
    },
    inputLabel: {
        fontSize: 14,
        fontWeight: '600',
        color: Colors.text,
        marginBottom: 8,
    },
    textInput: {
        width: '100%',
        backgroundColor: '#ffffff',
        height: 54,
        borderRadius: 12,
        paddingHorizontal: 16,
        fontSize: 16,
        color: Colors.text,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.02,
        shadowRadius: 3,
        elevation: 1,
    },
    continueButton: {
        flexDirection: 'row',
        backgroundColor: Colors.text, // Reuses primary color structure from theme
        width: '100%',
        height: 54,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 6,
        elevation: 4,
    },
    continueButtonDisabled: {
        opacity: 0.6, // Dim down the button visually when name state is empty
    },
    continueButtonText: {
        color: '#ffffff',
        fontSize: 16,
        fontWeight: 'bold',
    },
    buttonIcon: {
        marginLeft: 8,
        marginTop: 1,
    },
});