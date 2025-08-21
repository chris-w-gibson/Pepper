import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { StackNavigationProp, StackScreenProps } from '@react-navigation/stack';
import { AuthStackParamList } from '../../navigation/AuthNavigator';
import { useTheme } from '../../hooks/useTheme';
import { useAuth } from '../../hooks/useAuth';
import { authAPI } from '../../services/api';

type Props = StackScreenProps<AuthStackParamList, 'VerifyOTP'>;
type NavigationProp = StackNavigationProp<AuthStackParamList, 'VerifyOTP'>;

export function VerifyOTPScreen() {
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<Props['route']>();
  const theme = useTheme();
  const { login } = useAuth();
  const [code, setCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleVerifyOTP = async () => {
    if (code.length !== 6) {
      Alert.alert('Error', 'Please enter a 6-digit code');
      return;
    }

    setIsLoading(true);
    try {
      const response = await authAPI.verifyOTP(route.params.phone, code);
      const { token, refreshToken, user } = response.data;
      
      await login(token, refreshToken, user);
      
      // Navigate based on user state
      if (!user.datingType || user.datingType === 'Undeclared') {
        navigation.navigate('Quiz');
      } else if (user.profileCompleteness < 50) {
        navigation.navigate('ProfileSetup');
      }
      // Otherwise, the RootNavigator will handle showing the main app
    } catch (error) {
      Alert.alert('Error', 'Invalid verification code. Please try again.');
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
          <Text style={[styles.title, { color: theme.colors.text }]}>Verify your number</Text>
          <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
            Enter the code sent to {route.params.phone}
          </Text>
        </View>

        <View style={styles.inputContainer}>
          <TextInput
            style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border }]}
            placeholder="000000"
            placeholderTextColor={theme.colors.textSecondary}
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            maxLength={6}
            autoFocus
          />
        </View>

        <TouchableOpacity
          style={[
            styles.button,
            { backgroundColor: theme.colors.primary },
            (!code || isLoading) && styles.buttonDisabled,
          ]}
          onPress={handleVerifyOTP}
          disabled={!code || isLoading}
        >
          <Text style={styles.buttonText}>{isLoading ? 'Verifying...' : 'Verify'}</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.resendButton}>
          <Text style={[styles.resendText, { color: theme.colors.primary }]}>
            Didn't receive code? Resend
          </Text>
        </TouchableOpacity>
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
    fontSize: 32,
    paddingVertical: 16,
    borderBottomWidth: 2,
    textAlign: 'center',
    letterSpacing: 8,
    fontWeight: '600',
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
  resendButton: {
    marginTop: 32,
    alignItems: 'center',
  },
  resendText: {
    fontSize: 16,
  },
});