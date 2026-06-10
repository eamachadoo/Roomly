import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
    FlatList,
    Modal,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import {
    COUNTRY_CALLING_CODES,
    CountryCallingCode,
    countryFlag,
} from '../constants/countryCallingCodes';
import { Colors } from '../constants/theme';

interface CountryPhoneInputProps {
    value: string;
    onChangeText: (value: string) => void;
    selectedCountry: CountryCallingCode;
    onSelectCountry: (country: CountryCallingCode) => void;
    hasError?: boolean;
    placeholder?: string;
    onFocus?: () => void;
    onBlur?: () => void;
}

export default function CountryPhoneInput({
    value,
    onChangeText,
    selectedCountry,
    onSelectCountry,
    hasError = false,
    placeholder = 'Phone number',
    onFocus,
    onBlur,
}: CountryPhoneInputProps) {
    const [isPickerOpen, setIsPickerOpen] = useState(false);
    const [search, setSearch] = useState('');

    const filteredCountries = useMemo(() => {
        const query = search.trim().toLowerCase();
        if (!query) return COUNTRY_CALLING_CODES;

        return COUNTRY_CALLING_CODES.filter(country =>
            country.name.toLowerCase().includes(query)
            || country.dialCode.includes(query)
            || country.isoCode.toLowerCase().includes(query)
        );
    }, [search]);

    const openPicker = () => {
        setSearch('');
        setIsPickerOpen(true);
    };

    return (
        <>
            <View style={[styles.phoneRow, hasError && styles.phoneRowError]}>
                <TouchableOpacity
                    style={styles.countryButton}
                    onPress={openPicker}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityLabel={`Country code, ${selectedCountry.name} ${selectedCountry.dialCode}`}
                >
                    <Text style={styles.countryFlag}>{countryFlag(selectedCountry.isoCode)}</Text>
                    <Text style={styles.countryCode}>{selectedCountry.dialCode}</Text>
                    <Ionicons name="chevron-down" size={14} color={Colors.tabIconDefault} />
                </TouchableOpacity>
                <View style={styles.phoneDivider} />
                <TextInput
                    style={styles.phoneInput}
                    placeholder={placeholder}
                    placeholderTextColor={Colors.tabIconDefault}
                    value={value}
                    onChangeText={text => onChangeText(text.replace(/[^\d\s().-]/g, ''))}
                    onFocus={onFocus}
                    onBlur={onBlur}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="phone-pad"
                    textContentType="telephoneNumber"
                    maxLength={20}
                />
            </View>

            <Modal
                visible={isPickerOpen}
                transparent
                animationType="slide"
                statusBarTranslucent
                onRequestClose={() => setIsPickerOpen(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modal}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Select country</Text>
                            <TouchableOpacity
                                style={styles.modalClose}
                                onPress={() => setIsPickerOpen(false)}
                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                accessibilityRole="button"
                                accessibilityLabel="Close country selector"
                            >
                                <Ionicons name="close" size={22} color={Colors.text} />
                            </TouchableOpacity>
                        </View>
                        <View style={styles.searchRow}>
                            <Ionicons name="search" size={18} color={Colors.tabIconDefault} />
                            <TextInput
                                style={styles.searchInput}
                                value={search}
                                onChangeText={setSearch}
                                placeholder="Search country or code"
                                placeholderTextColor={Colors.tabIconDefault}
                                autoCapitalize="none"
                                autoCorrect={false}
                            />
                        </View>
                        <FlatList
                            data={filteredCountries}
                            keyExtractor={country => country.isoCode}
                            keyboardShouldPersistTaps="handled"
                            showsVerticalScrollIndicator={false}
                            renderItem={({ item }) => {
                                const isSelected = item.isoCode === selectedCountry.isoCode;
                                return (
                                    <TouchableOpacity
                                        style={[styles.countryOption, isSelected && styles.countryOptionSelected]}
                                        onPress={() => {
                                            onSelectCountry(item);
                                            setIsPickerOpen(false);
                                        }}
                                        activeOpacity={0.7}
                                    >
                                        <Text style={styles.optionFlag}>{countryFlag(item.isoCode)}</Text>
                                        <Text style={styles.optionName}>{item.name}</Text>
                                        <Text style={styles.optionCode}>{item.dialCode}</Text>
                                        {isSelected && (
                                            <Ionicons name="checkmark" size={18} color={Colors.tint_dark} />
                                        )}
                                    </TouchableOpacity>
                                );
                            }}
                            ListEmptyComponent={
                                <Text style={styles.emptyText}>No countries found</Text>
                            }
                        />
                    </View>
                </View>
            </Modal>
        </>
    );
}

const styles = StyleSheet.create({
    phoneRow: {
        flexDirection: 'row',
        alignItems: 'center',
        width: '100%',
        height: 50,
        backgroundColor: Colors.background_light,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: 'transparent',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 3,
        elevation: 1,
        overflow: 'hidden',
    },
    phoneRowError: {
        borderColor: Colors.error,
    },
    countryButton: {
        height: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingLeft: 12,
        paddingRight: 8,
    },
    countryFlag: {
        fontSize: 20,
    },
    countryCode: {
        fontSize: 13,
        fontWeight: '600',
        color: Colors.text,
    },
    phoneDivider: {
        width: StyleSheet.hairlineWidth,
        height: 28,
        backgroundColor: Colors.icon,
    },
    phoneInput: {
        flex: 1,
        height: '100%',
        paddingHorizontal: 12,
        fontSize: 14,
        color: Colors.text,
    },
    modalOverlay: {
        flex: 1,
        justifyContent: 'flex-end',
        backgroundColor: 'rgba(0,0,0,0.45)',
    },
    modal: {
        height: '78%',
        backgroundColor: Colors.background_light,
        borderTopLeftRadius: 18,
        borderTopRightRadius: 18,
        paddingTop: 16,
        paddingHorizontal: 16,
        paddingBottom: 24,
    },
    modalHeader: {
        minHeight: 40,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    modalTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: Colors.text,
    },
    modalClose: {
        width: 36,
        height: 36,
        alignItems: 'center',
        justifyContent: 'center',
    },
    searchRow: {
        height: 46,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 14,
        marginBottom: 10,
        borderRadius: 10,
        backgroundColor: Colors.background,
        borderWidth: 1,
        borderColor: Colors.background_dark,
    },
    searchInput: {
        flex: 1,
        height: '100%',
        fontSize: 15,
        color: Colors.text,
    },
    countryOption: {
        minHeight: 54,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 10,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: Colors.background_dark,
    },
    countryOptionSelected: {
        backgroundColor: Colors.background,
    },
    optionFlag: {
        width: 30,
        fontSize: 22,
    },
    optionName: {
        flex: 1,
        fontSize: 15,
        color: Colors.text,
    },
    optionCode: {
        fontSize: 14,
        fontWeight: '600',
        color: Colors.tabIconDefault,
    },
    emptyText: {
        paddingVertical: 32,
        textAlign: 'center',
        color: Colors.tabIconDefault,
    },
});
