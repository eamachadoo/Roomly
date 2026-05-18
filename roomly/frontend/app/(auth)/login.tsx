import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, Image, ActivityIndicator } from 'react-native';
import AlertModal from '../../src/components/AlertModal';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Colors } from '../../src/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { AuthStyles } from '../../src/styles/AuthStyles';
import { api } from '../../src/api/auth';
import { useAuth } from '../../src/context/AuthContext';

export default function LoginScreen() {
    const router = useRouter();
    const { setAuthState } = useAuth();
    const [identifier, setIdentifier] = useState('');
    const [password, setPassword] = useState('');
    const [isPasswordVisible, setIsPasswordVisible] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [showErrors, setShowErrors] = useState(false);
    const [alert, setAlert] = useState({ visible: false, title: '', message: '' });


    const handleLogin = async () => {
        if (!identifier || !password) {
            setShowErrors(true);
            setAlert({ visible: true, title: 'Login Failed', message: 'Please fill in all fields'});
            return;
        }
        setShowErrors(false);
        setIsLoading(true);
        try {
            const data = await api.login(identifier, password);
            await AsyncStorage.setItem('token', data.token!);
            await AsyncStorage.setItem('user', JSON.stringify(data.user));
            setAuthState({ isAuthenticated: true, hasName: !!data.user.name?.trim() });
        }
        catch (err: any) {
            setAlert({ visible: true, title: 'Login Failed', message: err.message });
        }
        finally {
            setIsLoading(false);
        }
    };

    return (
        <View style={AuthStyles.container}>
            <Image
                source={require('../../assets/images/roomly_logo.png')}
                style={AuthStyles.logo}
                resizeMode="contain"
            />
            <View style={AuthStyles.blankSeperator} />
            <View style={AuthStyles.lineSeperator} />
            <View style={AuthStyles.blankSeperator} />
            {/* --- Phone Number / Email Input Group --- */}
            <View style={AuthStyles.inputGroup}>
                <Text style={AuthStyles.label}>Email or Phone Number</Text>
                <TextInput 
                    style={[AuthStyles.input, showErrors && !identifier && { borderColor: Colors.error }]}
                    placeholder="..."
                    value={identifier}
                    onChangeText={setIdentifier}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="default"
                    maxLength={100}
                />
            </View>
            <View style={AuthStyles.blankSeperator} />
            {/* --- Password Input Group --- */}
            <View style={AuthStyles.inputGroup}>
                <Text style={AuthStyles.label}>Password</Text>
                <View style={[AuthStyles.passwordContainer, showErrors && !password && { borderColor: Colors.error }]}>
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
            <TouchableOpacity 
                onPress={() => console.log("Navigate to Forgot Password")}
                style={AuthStyles.forgotPasswordContainer}
            >
                <Text style={AuthStyles.forgotPasswordText}>Forgot your password?</Text>
            </TouchableOpacity>
            <View style={AuthStyles.blankSeperator} />
            <TouchableOpacity 
                style={AuthStyles.loginButton} 
                onPress={handleLogin}
                activeOpacity={0.8}
                disabled={isLoading}
            >
                {isLoading 
                    ? <ActivityIndicator color="#fff" />
                    : <Text style={AuthStyles.loginButtonText}>Login</Text>
                }
            </TouchableOpacity>
            <View style={AuthStyles.createAccountContainer}>
                <Text style={AuthStyles.createAccountText}>New to Roomly? </Text>
                <TouchableOpacity onPress={() => router.push('/(auth)/register')}>
                    <Text style={AuthStyles.createAccountLink}>Register here!</Text>
                </TouchableOpacity>
            </View>
            <View style={AuthStyles.blankSeperator}/>
            <AlertModal
                visible={alert.visible}
                title={alert.title}
                message={alert.message}
                onClose={() => setAlert({ ...alert, visible: false })}
            />
        </View>
    )
}