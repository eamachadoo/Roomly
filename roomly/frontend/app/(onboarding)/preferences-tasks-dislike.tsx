import React, { useState } from 'react';
import {
    View, Text, TouchableOpacity, StyleSheet,
    ScrollView, ActivityIndicator, Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Colors, Fonts } from '../../src/constants/theme';
import { AuthStyles } from '../../src/styles/AuthStyles';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { COMMON_CHORES } from '../../src/constants/chores';
import AlertModal from '../../src/components/AlertModal';
import StepDots from '../../src/components/StepDots';

export default function PreferencesTasksDislikeScreen() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const [likedTasks, setLikedTasks] = useState<Set<string>>(new Set());
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [isLoading, setIsLoading] = useState(false);
    const [alert, setAlert] = useState({ visible: false, title: '', message: '' });

    React.useEffect(() => {
        AsyncStorage.getItem('preferred_tasks').then(raw => {
            if (raw) setLikedTasks(new Set(JSON.parse(raw)));
        });
    }, []);

    const toggle = (name: string) => {
        setSelected(prev => {
            const next = new Set(prev);
            if (next.has(name)) {
                next.delete(name);
            } else {
                next.add(name);
            }
            return next;
        });
    };

    const handleContinue = async () => {
        if (selected.size < 3 || selected.size > 5) {
            setAlert({
                visible: true,
                title: 'Invalid Selection',
                message: 'Please choose between 3 and 5 tasks.',
            });
            return;
        }
        setIsLoading(true);
        try {
            await AsyncStorage.setItem('disliked_tasks', JSON.stringify(Array.from(selected)));
            router.push('/(onboarding)/preferences-schedule');
        } finally {
            setIsLoading(false);
        }
    };

    const canContinue = selected.size >= 3 && selected.size <= 5;

    return (
        <View style={styles.container}>
            <View style={[styles.topSection, { paddingTop: insets.top + 10 }]}>
                <TouchableOpacity style={styles.backButton} onPress={() => router.back()} activeOpacity={0.8}>
                    <Ionicons name="chevron-back" size={25} color={Colors.background_light} />
                </TouchableOpacity>
                <Text style={styles.title}>Task Preferences</Text>
            </View>

            <View style={styles.body}>
                <Text style={styles.intro}>
                    Now, let us know which tasks you would rather avoid doing.
                </Text>
                <Text style={styles.sub}>From the list below, choose 3–5 options.</Text>

                <View style={styles.section}>
                    <ScrollView
                        style={styles.scroll}
                        contentContainerStyle={styles.scrollContent}
                        showsVerticalScrollIndicator={false}
                    >
                        <View style={styles.choreList}>
                            {COMMON_CHORES.filter(c => !likedTasks.has(c.name)).map(chore => {
                                const isSelected = selected.has(chore.name);
                                return (
                                    <TouchableOpacity
                                        key={chore.name}
                                        style={[styles.choreRow, isSelected && styles.choreRowSelected]}
                                        onPress={() => toggle(chore.name)}
                                        activeOpacity={0.7}
                                    >
                                        <View style={[styles.choreCheck, isSelected && styles.choreCheckSelected]}>
                                            {isSelected && <Ionicons name="checkmark" size={14} color={Colors.background_light} />}
                                        </View>
                                        <View style={[styles.choreIconBg, isSelected && styles.choreIconBgSelected]}>
                                            <Image
                                                source={chore.image}
                                                style={[
                                                    styles.choreIcon,
                                                    { tintColor: isSelected ? Colors.background_light : Colors.tint_dark },
                                                ]}
                                                resizeMode="contain"
                                            />
                                        </View>
                                        <Text style={[styles.choreName, isSelected && styles.choreNameSelected]} numberOfLines={1}>
                                            {chore.name}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </ScrollView>
                </View>

                <Text style={styles.counter}>{selected.size} of 5 selected</Text>

                <TouchableOpacity
                    style={[AuthStyles.loginButton, !canContinue && styles.buttonDisabled]}
                    onPress={handleContinue}
                    activeOpacity={0.8}
                    disabled={isLoading}
                >
                    {isLoading
                        ? <ActivityIndicator color="#fff" />
                        : <Text style={AuthStyles.loginButtonText}>Continue</Text>
                    }
                </TouchableOpacity>
                <StepDots total={3} current={2} />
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
    },
    topSection: {
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: Colors.tint_dark,
        padding: 10,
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
        padding: 24,
        paddingTop: 28,
        paddingBottom: 32,
    },
    intro: {
        fontSize: 15,
        color: Colors.text,
        lineHeight: 23,
        marginBottom: 6,
    },
    sub: {
        fontSize: 13,
        fontWeight: '500',
        color: Colors.tabIconDefault,
        marginBottom: 20,
    },
    section: {
        flex: 1,
        backgroundColor: Colors.background,
        borderRadius: 12,
        padding: 12,
        marginBottom: 12,
    },
    scroll: {
        flex: 1,
    },
    scrollContent: {
        paddingHorizontal: 4,
        paddingVertical: 4,
    },
    choreList: {
        gap: 8,
    },
    choreRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: Colors.background_light,
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderWidth: 1.5,
        borderColor: 'transparent',
        gap: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.06,
        shadowRadius: 4,
        elevation: 2,
    },
    choreRowSelected: {
        borderColor: Colors.tint_dark,
    },
    choreCheck: {
        width: 22,
        height: 22,
        borderRadius: 6,
        borderWidth: 1.5,
        borderColor: Colors.background_dark,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: Colors.background_light,
    },
    choreCheckSelected: {
        backgroundColor: Colors.tint_dark,
        borderColor: Colors.tint_dark,
    },
    choreIconBg: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: Colors.background_dark,
        alignItems: 'center',
        justifyContent: 'center',
    },
    choreIconBgSelected: {
        backgroundColor: Colors.tint_dark,
    },
    choreIcon: {
        width: 18,
        height: 18,
    },
    choreName: {
        fontSize: 14,
        fontWeight: '500',
        color: Colors.text,
        flex: 1,
    },
    choreNameSelected: {
        fontWeight: '600',
        color: Colors.tint_dark,
    },
    counter: {
        fontSize: 13,
        fontWeight: '500',
        color: Colors.tabIconDefault,
        textAlign: 'center',
        marginBottom: 12,
    },
    buttonDisabled: {
        opacity: 0.5,
    },
});
