import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { AuthStackParamList } from '../../navigation/AuthNavigator';
import { useTheme } from '../../hooks/useTheme';
import { authAPI } from '../../services/api';

type NavigationProp = StackNavigationProp<AuthStackParamList, 'PhoneAuth'>;

export function PhoneAuthScreen() {
  const navigation = useNavigation<NavigationProp>();
  const theme = useTheme();
  const [phone, setPhone] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSendOTP = async () => {
    if (!phone || phone.length < 10) {
      Alert.alert('Error', 'Please enter a valid phone number');
      return;
    }

    setIsLoading(true);
    try {
      await authAPI.sendOTP(phone);
      navigation.navigate('VerifyOTP', { phone });
    } catch (error) {
      Alert.alert('Error', 'Failed to send verification code. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <View style={styles.content}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <Text style={styles.backIcon}>←</Text>
        </TouchableOpacity>

        <View style={styles.header}>
          <Text style={[styles.title, { color: theme.colors.text }]}>Enter your number</Text>
          <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
            We'll send you a verification code
          </Text>
        </View>

        <View style={styles.inputContainer}>
          <TextInput
            style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border }]}
            placeholder="+1 (555) 123-4567"
            placeholderTextColor={theme.colors.textSecondary}
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            autoFocus
          />
        </View>

        <TouchableOpacity
          style={[
            styles.button,
            { backgroundColor: theme.colors.primary },
            (!phone || isLoading) && styles.buttonDisabled,
          ]}
          onPress={handleSendOTP}
          disabled={!phone || isLoading}
        >
          <Text style={styles.buttonText}>{isLoading ? 'Sending...' : 'Send Code'}</Text>
        </TouchableOpacity>

        <Text style={[styles.disclaimer, { color: theme.colors.textSecondary }]}>
          By continuing, you confirm that you're authorized to use this number and agree to receive SMS texts.
          Message and data rates may apply.
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
  },
  backButton: {
    paddingVertical: 16,
  },
  backIcon: {
    fontSize: 24,
  },
  header: {
    marginTop: 32,
    marginBottom: 48,
  },
  title: {
    fontSize: 32,
    fontWeight: '700',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 18,
  },
  inputContainer: {
    marginBottom: 32,
  },
  input: {
    fontSize: 18,
    paddingVertical: 16,
    borderBottomWidth: 2,
  },
  button: {
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '600',
  },
  disclaimer: {
    fontSize: 12,
    textAlign: 'center',
    marginTop: 32,
    lineHeight: 18,
  },
});