import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { DatingQuizScreen } from '@/screens/onboarding/DatingQuizScreen';
import { ProfileSetupScreen } from '@/screens/onboarding/ProfileSetupScreen';
import { PhotoUploadScreen } from '@/screens/onboarding/PhotoUploadScreen';
import { LocationPermissionScreen } from '@/screens/onboarding/LocationPermissionScreen';
import { NotificationPermissionScreen } from '@/screens/onboarding/NotificationPermissionScreen';

export type OnboardingStackParamList = {
  DatingQuiz: undefined;
  ProfileSetup: undefined;
  PhotoUpload: undefined;
  LocationPermission: undefined;
  NotificationPermission: undefined;
};

const Stack = createNativeStackNavigator<OnboardingStackParamList>();

export function OnboardingNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="DatingQuiz" component={DatingQuizScreen} />
      <Stack.Screen name="ProfileSetup" component={ProfileSetupScreen} />
      <Stack.Screen name="PhotoUpload" component={PhotoUploadScreen} />
      <Stack.Screen name="LocationPermission" component={LocationPermissionScreen} />
      <Stack.Screen name="NotificationPermission" component={NotificationPermissionScreen} />
    </Stack.Navigator>
  );
}