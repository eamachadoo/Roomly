import { Tabs, useRouter, usePathname } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import {
    View, StyleSheet, Image, TouchableOpacity, Text,
    Modal, Animated, TouchableWithoutFeedback, ScrollView,
    Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Colors, Fonts } from '../../src/constants/theme';
import { BlurView } from 'expo-blur';
import { useHousehold, FocusedHousehold } from '../../src/context/HouseholdContext';
import { householdApi } from '../../src/api/household';
import { notificationApi } from '../../src/api/notifications';

const costsIcon = require('../../assets/images/cost_icon.png');
const homeIcon = require('../../assets/images/home_icon.png');
const tasksIcon = require('../../assets/images/tasks_icon.png');
const houseIcon = require('../../assets/images/household_icon.png');

const HEADER_HEIGHT = 73;

export default function TabLayout() {
    const { focusedHousehold, setFocusedHousehold, allHouseholds, setAllHouseholds } = useHousehold();
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const headerTopInset = Platform.select({ ios: insets.top, default: 0 }) ?? 0;
    const tabBarBottomInset = Platform.select({ ios: insets.bottom, default: 0 }) ?? 0;
    const [switcherOpen, setSwitcherOpen] = useState(false);
    const slideAnim = useRef(new Animated.Value(400)).current;
    const [unreadCount, setUnreadCount] = useState(0);
    const pathname = usePathname();
    const prevPath = useRef<string>('');

    const fetchUnreadCount = async () => {
        const token = await AsyncStorage.getItem('token');
        if (!token) return;
        try {
            const items = await notificationApi.getAll(token, true);
            setUnreadCount(items.length);
        } catch {}
    };

    useEffect(() => {
        fetchUnreadCount();
        const interval = setInterval(fetchUnreadCount, 30_000);
        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        if (prevPath.current === '/notifications') fetchUnreadCount();
        prevPath.current = pathname;
    }, [pathname]);

    const openSwitcher = () => {
        setSwitcherOpen(true);
        Animated.spring(slideAnim, {
            toValue: 0,
            useNativeDriver: true,
            tension: 80,
            friction: 12,
        }).start();
    };

    const closeSwitcher = () => {
        Animated.timing(slideAnim, {
            toValue: 400,
            duration: 200,
            useNativeDriver: true,
        }).start(() => setSwitcherOpen(false));
    };

    const handleSelect = async (household: FocusedHousehold) => {
        closeSwitcher();
        await AsyncStorage.setItem('focused_household_id', String(household.id));
        setFocusedHousehold(household);
    };

    // Refresh household list whenever switcher opens
    useEffect(() => {
        if (!switcherOpen) return;
        (async () => {
            const token = await AsyncStorage.getItem('token');
            if (!token) return;
            try {
                const households = await householdApi.getUserHouseholds(token);
                setAllHouseholds(households);
            } catch {}
        })();
    }, [switcherOpen]);

    return (
        <View style={{ flex: 1 }}>
            <Tabs
                initialRouteName="home"
                screenOptions={{
                    tabBarActiveTintColor: Colors.tabIconSelected,
                    tabBarInactiveTintColor: Colors.tabIconDefault,
                    tabBarStyle: [
                        styles.tabBar,
                        {
                            height: 65 + tabBarBottomInset,
                            paddingBottom: tabBarBottomInset || 6,
                        },
                    ],
                    tabBarItemStyle: styles.tabBarItem,
                    tabBarLabelStyle: styles.tabBarLabel,
                    tabBarBackground: () => (
                        <View style={StyleSheet.absoluteFill}>
                            <BlurView tint="light" intensity={80} style={StyleSheet.absoluteFill} />
                            <View style={styles.tabBarOverlay} />
                        </View>
                    ),
                    headerTransparent: false,
                    headerTintColor: Colors.tint,
                    headerStyle: [
                        styles.header,
                        { height: HEADER_HEIGHT + headerTopInset },
                    ],
                    headerStatusBarHeight: headerTopInset,
                    headerLeft: () => (
                        <TouchableOpacity
                            style={styles.headerLeftButton}
                            onPress={() => console.log('List button pressed!')}
                            activeOpacity={0.7}
                        >
                            <Ionicons name="menu" size={32} color={Colors.background_light} />
                        </TouchableOpacity>
                    ),
                    headerRight: () => (
                        <View style={styles.headerRightContainer}>
                            <TouchableOpacity
                                style={styles.headerRightButton}
                                onPress={() => router.push('/notifications')}
                                activeOpacity={0.7}
                            >
                                <Ionicons name="notifications" size={26} color={Colors.background_light} />
                                {unreadCount > 0 && (
                                    <View style={styles.badge}>
                                        <Text style={styles.badgeText}>
                                            {unreadCount > 99 ? '99+' : String(unreadCount)}
                                        </Text>
                                    </View>
                                )}
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.headerRightButton}
                                onPress={() => router.push('/profile')}
                                activeOpacity={0.7}
                            >
                                <Ionicons name="person-circle-outline" size={28} color={Colors.background_light} />
                            </TouchableOpacity>
                        </View>
                    ),
                    headerTitleAlign: 'center',
                    headerTitle: () => (
                        <TouchableOpacity
                            style={styles.headerTitleButton}
                            onPress={openSwitcher}
                            activeOpacity={0.7}
                        >
                            <Text style={styles.headerTitleText}>{focusedHousehold?.name ?? 'My Household'}</Text>
                            <Ionicons name="chevron-down" size={16} color={Colors.background_light} style={styles.chevronIcon} />
                        </TouchableOpacity>
                    ),
                    sceneStyle: styles.screenScene,
                }}
            >
                <Tabs.Screen
                    name="shop"
                    options={{
                        title: 'Shop',
                        tabBarLabel: 'Shop',
                        tabBarIcon: ({ color, focused }) => (
                            <Ionicons name={focused ? 'cart' : 'cart-outline'} size={24} color={color} />
                        ),
                    }}
                />
                <Tabs.Screen
                    name="costs"
                    options={{
                        title: 'Costs',
                        tabBarLabel: 'Costs',
                        tabBarIcon: ({ color }) => (
                            <Image source={costsIcon} style={[styles.tabIcon, { tintColor: color }]} />
                        ),
                    }}
                />
                <Tabs.Screen
                    name="home"
                    options={{
                        title: 'Home',
                        tabBarLabel: 'Home',
                        tabBarIcon: ({ color }) => (
                            <Image source={homeIcon} style={[styles.tabIcon, { tintColor: color }]} />
                        ),
                    }}
                />
                <Tabs.Screen
                    name="tasks"
                    options={{
                        title: 'Tasks',
                        tabBarLabel: 'Tasks',
                        tabBarIcon: ({ color }) => (
                            <Image source={tasksIcon} style={[styles.tabIcon, { tintColor: color }]} />
                        ),
                    }}
                />
                <Tabs.Screen
                    name="house"
                    options={{
                        title: 'House',
                        tabBarLabel: 'House',
                        tabBarIcon: ({ color }) => (
                            <Image source={houseIcon} style={[styles.tabIcon, { tintColor: color }]} />
                        ),
                    }}
                />
            </Tabs>

            <Modal visible={switcherOpen} transparent statusBarTranslucent animationType="none" onRequestClose={closeSwitcher}>
                <TouchableWithoutFeedback onPress={closeSwitcher}>
                    <View style={styles.overlay}>
                        <TouchableWithoutFeedback>
                            <Animated.View
                                style={[
                                    styles.dropdown,
                                    { bottom: 0, paddingBottom: insets.bottom + 8, transform: [{ translateY: slideAnim }] },
                                ]}
                            >
                                <View style={styles.dragHandle} />
                                <Text style={styles.sheetTitle}>Households</Text>
                                <ScrollView bounces={false} showsVerticalScrollIndicator={false}>
                                    {allHouseholds.map(h => {
                                        const active = h.id === focusedHousehold?.id;
                                        return (
                                            <TouchableOpacity
                                                key={h.id}
                                                style={[styles.householdRow, active && styles.householdRowActive]}
                                                onPress={() => handleSelect(h)}
                                                activeOpacity={0.7}
                                            >
                                                <View style={[styles.householdIcon, active && styles.householdIconActive]}>
                                                    <Ionicons name="home" size={18} color={active ? Colors.background_light : Colors.tint_dark} />
                                                </View>
                                                <Text style={[styles.householdName, active && styles.householdNameActive]}>
                                                    {h.name}
                                                </Text>
                                                {active && <Ionicons name="checkmark" size={18} color={Colors.tint_dark} />}
                                            </TouchableOpacity>
                                        );
                                    })}
                                </ScrollView>

                                <View style={styles.divider} />

                                <TouchableOpacity
                                    style={styles.newHouseholdButton}
                                    onPress={() => {
                                        closeSwitcher();
                                        router.push('/(onboarding)/household-selector');
                                    }}
                                    activeOpacity={0.7}
                                >
                                    <View style={styles.newHouseholdIcon}>
                                        <Ionicons name="add" size={20} color={Colors.tint_dark} />
                                    </View>
                                    <Text style={styles.newHouseholdText}>New Household</Text>
                                </TouchableOpacity>
                            </Animated.View>
                        </TouchableWithoutFeedback>
                    </View>
                </TouchableWithoutFeedback>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    screenScene: {
        backgroundColor: Colors.background_light,
    },
    tabBar: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: 'transparent',
        borderTopWidth: 0,
        paddingTop: 6,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.08,
        shadowRadius: 8,
        elevation: 10,
    },
    tabBarItem: {
        paddingTop: 2,
    },
    tabBarLabel: {
        fontSize: 11,
        marginTop: 2,
    },
    tabBarOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: Colors.background_light,
        opacity: 0.8,
    },
    tabIcon: {
        width: 24,
        height: 24,
        resizeMode: 'contain',
    },
    header: {
        height: HEADER_HEIGHT,
        backgroundColor: Colors.tint_dark,
    },
    headerLeftButton: {
        marginLeft: 16,
    },
    headerRightContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginRight: 16,
    },
    headerRightButton: {
        padding: 4,
        marginLeft: 2,
    },
    badge: {
        position: 'absolute',
        top: 0,
        right: 0,
        minWidth: 16,
        height: 16,
        borderRadius: 8,
        backgroundColor: Colors.error,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 3,
    },
    badgeText: {
        fontSize: 9,
        fontWeight: '700',
        color: '#fff',
    },
    headerTitleButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 6,
        paddingHorizontal: 12,
    },
    headerTitleText: {
        fontFamily: Fonts.sifonn,
        fontWeight: 'bold',
        fontSize: 18,
        color: Colors.background_light,
    },
    chevronIcon: {
        marginLeft: 6,
        marginTop: 2,
    },
    // Modal / dropdown
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.25)',
    },
    dropdown: {
        position: 'absolute',
        left: 0,
        right: 0,
        backgroundColor: Colors.background_light,
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        paddingTop: 12,
        paddingBottom: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.12,
        shadowRadius: 10,
        elevation: 8,
        maxHeight: 420,
    },
    householdRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingVertical: 14,
        gap: 14,
    },
    householdRowActive: {
        backgroundColor: Colors.background,
    },
    householdIcon: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: Colors.background_dark,
        alignItems: 'center',
        justifyContent: 'center',
    },
    householdIconActive: {
        backgroundColor: Colors.tint_dark,
    },
    householdName: {
        flex: 1,
        fontSize: 16,
        fontWeight: '500',
        color: Colors.text,
    },
    householdNameActive: {
        fontWeight: '700',
        color: Colors.tint_dark,
    },
    divider: {
        height: 1,
        backgroundColor: Colors.background_dark,
        marginHorizontal: 16,
        marginVertical: 4,
    },
    newHouseholdButton: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingVertical: 14,
        gap: 14,
    },
    newHouseholdIcon: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: Colors.background_dark,
        borderWidth: 1.5,
        borderColor: Colors.tint_dark,
        borderStyle: 'dashed',
        alignItems: 'center',
        justifyContent: 'center',
    },
    newHouseholdText: {
        fontSize: 16,
        fontWeight: '500',
        color: Colors.tint_dark,
    },
    dragHandle: {
        width: 40,
        height: 4,
        borderRadius: 2,
        backgroundColor: Colors.background_dark,
        alignSelf: 'center',
        marginBottom: 12,
    },
    sheetTitle: {
        fontFamily: Fonts.sifonn,
        fontSize: 14,
        color: Colors.tabIconDefault,
        textTransform: 'uppercase',
        letterSpacing: 1,
        paddingHorizontal: 20,
        marginBottom: 4,
    },
});
