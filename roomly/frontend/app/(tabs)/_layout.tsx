import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { View, StyleSheet, Image } from 'react-native';
import { Colors, Fonts } from '../../src/constants/theme';
import { BlurView } from 'expo-blur';

const costsIcon = require('../../assets/images/cost_icon.png');
const homeIcon = require('../../assets/images/home_icon.png');
const tasksIcon = require('../../assets/images/tasks_icon.png');
const houseIcon = require('../../assets/images/household_icon.png');

export default function TabLayout() {
    return (
        <Tabs

            initialRouteName="home"

            screenOptions={{
                tabBarActiveTintColor: Colors.tabIconSelected,
                tabBarInactiveTintColor: Colors.tabIconDefault,

                tabBarTransparent: true, 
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
                headerTitleStyle: styles.headerTitle,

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
    header: {
        height: 70,
        backgroundColor: Colors.tint_dark,
    },
    headerTitle: {
        fontFamily: Fonts.sifonn,
        fontWeight: 'bold',
        fontSize: 20,
        color: Colors.text,
    },
    tabIcon: {
        width: 24,
        height: 24,
        resizeMode: 'contain',
    }
});