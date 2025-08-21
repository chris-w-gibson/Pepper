import React, { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';

import { AuthProvider } from '@/contexts/AuthContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { PushNotificationProvider } from '@/contexts/PushNotificationContext';
import { PepperProvider } from '@/contexts/PepperContext';
import { RootNavigator } from '@/navigation/RootNavigator';
import { setupNotifications } from '@/services/notifications';
import { purchaseService } from '@/services/purchases';
import { analytics } from '@/services/analytics';
import { crashReporting } from '@/services/crashReporting';
import { ErrorBoundary } from '@/components/ErrorBoundary';

// Keep the splash screen visible while we fetch resources
SplashScreen.preventAutoHideAsync();

// Configure notifications
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      staleTime: 1000 * 60 * 5, // 5 minutes
    },
  },
});

export default function App() {
  useEffect(() => {
    async function prepare() {
      try {
        // Initialize crash reporting
        crashReporting.initialize({
          dsn: process.env.EXPO_PUBLIC_SENTRY_DSN || '',
          environment: __DEV__ ? 'development' : 'production',
          enableInDevelopment: false,
        });

        // Initialize analytics
        await analytics.initialize();
        
        // Setup notifications
        await setupNotifications();
        
        // Configure purchases
        await purchaseService.configure();
        
        // Load any resources or data that we need prior to rendering
        // For example: fonts, user preferences, etc.
        
        // Artificially delay for two seconds to simulate a slow loading
        // experience. Remove this in production!
        await new Promise(resolve => setTimeout(resolve, 2000));
      } catch (e) {
        console.warn(e);
        crashReporting.captureException(e as Error);
      } finally {
        // Tell the application to render
        await SplashScreen.hideAsync();
      }
    }

    prepare();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <AuthProvider>
              <PepperProvider>
                <PushNotificationProvider>
                  <SafeAreaProvider>
                    <NavigationContainer>
                      <BottomSheetModalProvider>
                        <RootNavigator />
                        <StatusBar style="auto" />
                      </BottomSheetModalProvider>
                    </NavigationContainer>
                  </SafeAreaProvider>
                </PushNotificationProvider>
              </PepperProvider>
            </AuthProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    </GestureHandlerRootView>
  );
}