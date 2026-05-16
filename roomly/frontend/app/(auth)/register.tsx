// app/(auth)/register.tsx
import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, KeyboardAvoidingView, Platform, Alert, ActivityIndicator } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { AuthStyles } from '../../src/styles/AuthStyles';
import { Colors } from '../../src/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/api/auth';



export default function RegisterScreen() {
    const router = useRouter();
    const [email, setEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [isPasswordVisible, setIsPasswordVisible] = useState(false);
    const [isConfirmPasswordVisible, setIsConfirmPasswordVisible] = useState(false);
    const [isLoading, setIsLoading] = useState(false);

    const handleRegister = async () => {
        if (!email || !phone || !password || !confirmPassword) {
            Alert.alert('Error', 'Please fill in all required fields.');
            return;
        }
        if (password !== confirmPassword) {
            Alert.alert('Error', 'Passwords do not match.');
            return;
        }
        setIsLoading(true);
        try {
            await api.register(email, password, phone);
            const loginData = await api.login(email, password);
            await AsyncStorage.setItem('token', loginData.token!);
            await AsyncStorage.setItem('user', JSON.stringify(loginData.user));
            router.replace('/(onboarding)/household-selector');
        } catch (err: any) {
            Alert.alert('Registration Failed', err.message);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 60 : 0}
        >
            <ScrollView 
                contentContainerStyle={{ flexGrow: 1 }}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
            >
                <View style={AuthStyles.container}>
                    <Text style={AuthStyles.title}>Create an account</Text>
                    <View style={AuthStyles.blankSeperator} />
                    <View style={AuthStyles.lineSeperator} />
                    <View style={AuthStyles.blankSeperator} />
                    {/* --- Phone Input Group --- */}
                    <View style={AuthStyles.inputGroup}>
                        <Text style={AuthStyles.label}>Phone Number</Text>
                        <TextInput 
                            style={AuthStyles.input}
                            placeholder="..."
                            value={phone}
                            onChangeText={setPhone}
                            autoCapitalize="none"
                            autoCorrect={false}
                            keyboardType="phone-pad"
                            maxLength={20}
                        />
                    </View>
                    <View style={AuthStyles.blankSeperator} />
                    {/* --- Email Input Group --- */}
                    <View style={AuthStyles.inputGroup}>
                        <Text style={AuthStyles.label}>Email</Text>
                        <TextInput 
                            style={AuthStyles.input}
                            placeholder="..."
                            value={email}
                            onChangeText={setEmail}
                            autoCapitalize="none"
                            autoCorrect={false}
                            keyboardType="email-address"
                            maxLength={100}
                        />
                    </View>
                    <View style={AuthStyles.blankSeperator} />
                    {/* --- Password Input Group --- */}
                    <View style={AuthStyles.inputGroup}>
                        <Text style={AuthStyles.label}>Password</Text>
                        <View style={AuthStyles.passwordContainer}>
                            <TextInput 
                                style={AuthStyles.passwordInput}
                                placeholder="..."
                                value={password}
                                onChangeText={setPassword}
                                secureTextEntry={!isPasswordVisible}
                                autoCapitalize="none"
                                autoCorrect={false}
                                maxLength={64}
                            />
                            <TouchableOpacity 
                                onPress={() => setIsPasswordVisible(!isPasswordVisible)}
                                style={AuthStyles.eyeIcon}
                            >
                                <Ionicons 
                                    name={isPasswordVisible ? "eye-off" : "eye"} 
                                    size={22} 
                                    color={Colors.icon} 
                                />
                            </TouchableOpacity>
                        </View>
                    </View>
                    <View style={AuthStyles.blankSeperator} />
                    {/* --- Confirm Password Input Group --- */}
                    <View style={AuthStyles.inputGroup}>
                        <Text style={AuthStyles.label}>Confirm Password</Text>
                        <View style={[AuthStyles.passwordContainer,
                            confirmPassword.length > 0 && confirmPassword !== password 
                            ? { borderColor: Colors.error } : null
                        ]}>
                            <TextInput 
                                style={AuthStyles.passwordInput}
                                placeholder="..."
                                value={confirmPassword}
                                onChangeText={setConfirmPassword}
                                secureTextEntry={!isConfirmPasswordVisible}
                                autoCapitalize="none"
                                autoCorrect={false}
                                maxLength={64}
                            />
                            <TouchableOpacity 
                                onPress={() => setIsConfirmPasswordVisible(!isConfirmPasswordVisible)}
                                style={AuthStyles.eyeIcon}
                            >
                                <Ionicons 
                                    name={isConfirmPasswordVisible ? "eye-off" : "eye"} 
                                    size={22} 
                                    color={Colors.icon} 
                                />
                            </TouchableOpacity>
                        </View>
                    </View>
                    <View style={AuthStyles.blankSeperator} />
                    <TouchableOpacity 
                        style={AuthStyles.loginButton} 
                        onPress={handleRegister}
                        activeOpacity={0.8}
                        disabled={isLoading}
                    >
                        {isLoading
                            ? <ActivityIndicator color="#fff" />
                            : <Text style={AuthStyles.loginButtonText}>Register</Text>
                        }
                    </TouchableOpacity>
                    <View style={AuthStyles.createAccountContainer}>
                        <Text style={AuthStyles.createAccountText}>Already have an account? </Text>
                        <TouchableOpacity onPress={() => router.push('/(auth)/login')}>
                            <Text style={AuthStyles.createAccountLink}>Log in!</Text>
                        </TouchableOpacity>
                    </View>
                    <View style={AuthStyles.blankSeperator} />
                </View>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}