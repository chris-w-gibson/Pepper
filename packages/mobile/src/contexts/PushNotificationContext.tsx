import React, { createContext, useContext, ReactNode } from 'react';
import { usePushNotifications } from '@/hooks/usePushNotifications';

interface PushNotificationContextValue {
  expoPushToken: string | null;
  requestPermission: () => Promise<boolean>;
  updateNotificationSettings: (settings: {
    messages?: boolean;
    matches?: boolean;
    likes?: boolean;
    pepperDeals?: boolean;
    taskReminders?: boolean;
  }) => Promise<void>;
}

const PushNotificationContext = createContext<PushNotificationContextValue | undefined>(undefined);

export function PushNotificationProvider({ children }: { children: ReactNode }) {
  const pushNotifications = usePushNotifications();

  return (
    <PushNotificationContext.Provider
      value={{
        expoPushToken: pushNotifications.expoPushToken,
        requestPermission: pushNotifications.requestPermission,
        updateNotificationSettings: pushNotifications.updateNotificationSettings,
      }}
    >
      {children}
    </PushNotificationContext.Provider>
  );
}

export function usePushNotificationContext() {
  const context = useContext(PushNotificationContext);
  if (!context) {
    throw new Error('usePushNotificationContext must be used within PushNotificationProvider');
  }
  return context;
}
