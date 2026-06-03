import { StyleSheet } from 'react-native';
import { Colors, Fonts } from '../constants/theme';


export const AuthStyles = StyleSheet.create({
    container: {
        flex: 1,
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 40,
        backgroundColor: Colors.background_light,
    },
    logo: {
        width: 200,
        height: 125,
    },
    lineSeperator: {
        height: 5,
        width: '100%',
        backgroundColor: Colors.tint_dark,
        borderRadius: '25%', 
    },
    blankSeperator: {
        height: 30,
    },
    inputGroup: {
        width: '100%',
    },
    label: {
        fontSize: 16,
        color: Colors.text,
        marginLeft: 10,
        marginBottom: 3, 
    },
    fieldError: {
        marginTop: 4,
        marginLeft: 10,
        fontSize: 12,
        color: Colors.error,
    },
    title: {
        fontSize: 25,
        color: Colors.tint_dark,
    },
    input: {
        width: '100%',
        height: 50,
        backgroundColor: Colors.background_light,
        borderWidth: 3,
        borderColor: Colors.tint_dark,
        borderRadius: 12,
        paddingHorizontal: 15,
        fontSize: 14,
    },
    passwordContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        width: '100%',
        height: 50,
        backgroundColor: Colors.background_light,
        borderWidth: 3,
        borderColor: Colors.tint_dark,
        borderRadius: 12,
    },
    passwordInput: {
        flex: 1,
        height: '100%',
        paddingHorizontal: 15,
        fontSize: 14,
        color: Colors.text,
    },
    eyeIcon: {
        paddingHorizontal: 15,
    },
    forgotPasswordContainer: {
        width: '100%',
        alignItems: 'flex-end',
    },
    forgotPasswordText: {
        fontSize: 12,
        color: Colors.tint,
        textDecorationLine: 'underline',
        fontWeight: '400',
    },
    loginButton: {
        width: '100%',
        height: 65,
        backgroundColor: Colors.tint_dark,
        borderRadius: 20    ,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3,

    },
    loginButtonText: {
        color: Colors.background_light,
        fontSize: 25,
        fontFamily: Fonts.sifonn,
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    createAccountContainer: {
        flexDirection: 'row',
        marginTop: 10,
        justifyContent: 'center',
    },
    createAccountText: {
        fontSize: 12,
        color: Colors.text,
    },
    createAccountLink: {
        fontSize: 12,
        color: Colors.tint,
        fontWeight: '400',
        textDecorationLine: 'underline', 
    },
});
