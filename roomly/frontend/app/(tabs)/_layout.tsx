import { Tabs, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { View, StyleSheet, Image, TouchableOpacity, Text } from 'react-native';
import { Colors, Fonts } from '../../src/constants/theme';
import { BlurView } from 'expo-blur';
import { useHousehold } from '../../src/context/HouseholdContext';

const costsIcon = require('../../assets/images/cost_icon.png');
const homeIcon = require('../../assets/images/home_icon.png');
const tasksIcon = require('../../assets/images/tasks_icon.png');
const houseIcon = require('../../assets/images/household_icon.png');

export default function TabLayout() {
    const { focusedHousehold } = useHousehold();
    const router = useRouter();

    return (
        <Tabs

            initialRouteName="home"

            screenOptions={{
                tabBarActiveTintColor: Colors.tabIconSelected,
                tabBarInactiveTintColor: Colors.tabIconDefault,


                tabBarStyle: styles.tabBar,
                tabBarBackground: () => (
                    <View style={StyleSheet.absoluteFill}>
                        <BlurView
                            tint="light"
                            intensity={80}
                            style={StyleSheet.absoluteFill}
                        />
                        <View style={styles.tabBarOverlay} />
                    </View>
                ),
                headerTransparent: false, 
                headerTintColor: Colors.tint,
                headerStyle: styles.header,
                headerLeft: () => (
                    <TouchableOpacity 
                        style={styles.headerLeftButton}
                        onPress={() => console.log('List button pressed!')} // Placeholder for later
                        activeOpacity={0.7}
                    >
                        <Ionicons name="menu" size={32} color={Colors.background_light} />
                    </TouchableOpacity>
                ),
                headerRight: () => (
                    <View style={styles.headerRightContainer}>
                        {/* Notifications Button */}
                        <TouchableOpacity 
                            style={styles.headerRightButton}
                            onPress={() => console.log('Notifications button pressed!')}
                            activeOpacity={0.7}
                        >
                            <Ionicons name="notifications" size={26} color={Colors.background_light} />
                        </TouchableOpacity>

                        {/* Profile Button */}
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
                        onPress={() => console.log('Household switcher pressed!')}
                        activeOpacity={0.7}
                    >
                        <Text style={styles.headerTitleText}>{focusedHousehold?.name ?? 'My Household'}</Text>
                        <Ionicons name="chevron-down" size={16} color={Colors.background_light} style={styles.chevronIcon} />
                    </TouchableOpacity>
                ),

                sceneStyle: styles.screenScene,
            }}
        >
            {/* 1. SHOP */}
            <Tabs.Screen
                name="shop"
                options={{
                    title: 'Shop',
                    tabBarLabel: 'Shop',
                    tabBarIcon: ({ color, focused }) => (
                        <Ionicons name={focused ? "cart" : "cart-outline"} size={24} color={color} />
                    ),
                }}
            />

            {/* 2. COSTS */}
            <Tabs.Screen
                name="costs"
                options={{
                    title: 'Costs',
                    tabBarLabel: 'Costs',
                    tabBarIcon: ({ color }) => (
                        <Image 
                            source={costsIcon} 
                            style={[styles.tabIcon, { tintColor: color }]} 
                        />
                    ),
                }}
            />

            {/* 3. HOME (Center Tab) */}
            <Tabs.Screen
                name="home"
                options={{
                    title: 'Home',
                    tabBarLabel: 'Home',
                    tabBarIcon: ({ color }) => (
                        <Image 
                            source={homeIcon}
                            style={[styles.tabIcon, { tintColor: color }]} 
                        />
                    ),
                }}
            />

            {/* 4. TASKS */}
            <Tabs.Screen
                name="tasks"
                options={{
                    title: 'Tasks',
                    tabBarLabel: 'Tasks',
                    tabBarIcon: ({ color }) => (
                        <Image 
                            source={tasksIcon} 
                            style={[styles.tabIcon, { tintColor: color }]} 
                        />
                    ),
                }}
            />

            {/* 5. HOUSE */}
            <Tabs.Screen
                name="house"
                options={{
                    title: 'House',
                    tabBarLabel: 'House',
                    tabBarIcon: ({ color }) => (
                        <Image 
                            source={houseIcon} 
                            style={[styles.tabIcon, { tintColor: color }]} 
                        />
                    ),
                }}
            />
        </Tabs>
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
        height: 65,

        // --- FOOTER SHADOWS ---
        // iOS Shadow
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.08,
        shadowRadius: 8,
        // Android Shadow
        elevation: 10,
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
        height: 73,
        backgroundColor: Colors.tint_dark,
    },
    headerLeftButton: {
        marginLeft: 16,
        marginTop: -6,
    },
    headerRightContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginRight: 16,
        marginTop: -6,
    },
    headerRightButton: {
        padding: 4,
        marginLeft: 2,
    },
    headerTitleButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: -6,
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
    }
});