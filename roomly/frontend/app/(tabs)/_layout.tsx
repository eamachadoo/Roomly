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
                // 1. Structural Tab Settings
                tabBarActiveTintColor: Colors.tabIconSelected,
                tabBarInactiveTintColor: Colors.tabIconDefault,
                // 2. Structural Header Settings
                headerTintColor: Colors.tint,
                // 3. Applying Styles from StyleSheet
                tabBarStyle: styles.tabBar,
                headerStyle: styles.header,
                headerTitleStyle: styles.headerTitle,
                // 4. Header Background Component Structure
                headerBackground: () => (
                    <View style={StyleSheet.absoluteFill}>
                        <BlurView
                            tint="light"
                            intensity={80}
                            style={StyleSheet.absoluteFill}
                        />
                        <View style={styles.headerOverlay} />
                    </View>
                ),
            }}

            sceneStyle={styles.screenScene}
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
        backgroundColor: Colors.background, // Uses beige_1
    },
    tabBar: {
        backgroundColor: Colors.background_light,
    },
    header: {
        height: 70,
    },
    headerTitle: {
        fontFamily: Fonts.sifonn,
        fontWeight: 'bold',
        fontSize: 20,
        color: Colors.text,
    },
    headerOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: Colors.tint_dark,
    },
    tabIcon: {
        width: 24,
        height: 24,
        resizeMode: 'contain',
    }
});