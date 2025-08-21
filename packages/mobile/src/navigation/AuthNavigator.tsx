import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { WelcomeScreen } from '@/screens/auth/WelcomeScreen';
import { PhoneInputScreen } from '@/screens/auth/PhoneInputScreen';
import { OtpVerificationScreen } from '@/screens/auth/OtpVerificationScreen';

export type AuthStackParamList = {
  Welcome: undefined;
  PhoneInput: undefined;
  OtpVerification: {
    sessionId: string;
    recipient: string;
    channel: 'phone' | 'email';
  };
};

const Stack = createNativeStackNavigator<AuthStackParamList>();

export function AuthNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="Welcome" component={WelcomeScreen} />
      <Stack.Screen name="PhoneInput" component={PhoneInputScreen} />
      <Stack.Screen name="OtpVerification" component={OtpVerificationScreen} />
    </Stack.Navigator>
  );
}