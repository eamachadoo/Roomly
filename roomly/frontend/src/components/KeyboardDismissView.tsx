import React, { PropsWithChildren } from 'react';
import {
    Keyboard,
    Platform,
    StyleProp,
    StyleSheet,
    TouchableWithoutFeedback,
    View,
    ViewStyle,
} from 'react-native';

type KeyboardDismissViewProps = PropsWithChildren<{
    style?: StyleProp<ViewStyle>;
}>;

export default function KeyboardDismissView({ children, style }: KeyboardDismissViewProps) {
    if (Platform.OS === 'web') {
        return (
            <View style={[styles.container, style]}>
                {children}
            </View>
        );
    }

    return (
        <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
            <View style={[styles.container, style]}>
                {children}
            </View>
        </TouchableWithoutFeedback>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
});
