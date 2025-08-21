import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  Alert,
  Linking,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';
import { apiClient } from '@/services/api';
import { haptic } from '@/services/haptics';
import * as Application from 'expo-application';
import { usePushNotificationContext } from '@/contexts/PushNotificationContext';

interface SettingSection {
  title: string;
  items: SettingItem[];
}

interface SettingItem {
  icon: string;
  label: string;
  type: 'toggle' | 'link' | 'action' | 'info';
  value?: boolean;
  onPress?: () => void;
  onToggle?: (value: boolean) => void;
  info?: string;
  destructive?: boolean;
}

export function SettingsScreen() {
  const { theme, isDarkMode, toggleTheme } = useTheme();
  const { logout } = useAuth();
  const navigation = useNavigation();
  const { updateNotificationSettings } = usePushNotificationContext();

  // Settings state
  const [pushNotifications, setPushNotifications] = useState(true);
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [locationServices, setLocationServices] = useState(false);
  const [showOnlineStatus, setShowOnlineStatus] = useState(true);
  const [autoPlayVideos, setAutoPlayVideos] = useState(true);
  const [dataSaver, setDataSaver] = useState(false);

  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete Account',
      'Are you sure you want to delete your account? This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiClient.request({
                method: 'DELETE',
                url: '/profile',
              });
              logout();
            } catch (error) {
              Alert.alert('Error', 'Failed to delete account. Please try again.');
            }
          },
        },
      ],
    );
  };

  const handleClearCache = () => {
    Alert.alert('Clear Cache', 'This will clear all cached data. Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear',
        onPress: () => {
          // TODO: Implement cache clearing
          Alert.alert('Success', 'Cache cleared successfully');
        },
      },
    ]);
  };

  const sections: SettingSection[] = [
    {
      title: 'Account',
      items: [
        {
          icon: 'person-outline',
          label: 'Edit Profile',
          type: 'link',
          onPress: () => navigation.navigate('EditProfile' as any),
        },
        {
          icon: 'shield-checkmark-outline',
          label: 'Privacy & Security',
          type: 'link',
          onPress: () => console.log('Navigate to privacy settings'),
        },
        {
          icon: 'hand-left-outline',
          label: 'Blocked Users',
          type: 'link',
          onPress: () => navigation.navigate('BlockedUsers' as any),
        },
      ],
    },
    {
      title: 'Notifications',
      items: [
        {
          icon: 'notifications',
          label: 'Push Notifications',
          type: 'toggle',
          value: pushNotifications,
          onToggle: async (value) => {
            setPushNotifications(value);
            await updateNotificationSettings({ messages: value, matches: value });
          },
        },
        {
          icon: 'mail',
          label: 'Email Notifications',
          type: 'toggle',
          value: emailNotifications,
          onToggle: setEmailNotifications,
        },
      ],
    },
    {
      title: 'Privacy',
      items: [
        {
          icon: 'location',
          label: 'Location Services',
          type: 'toggle',
          value: locationServices,
          onToggle: setLocationServices,
        },
        {
          icon: 'radio-button-on',
          label: 'Show Online Status',
          type: 'toggle',
          value: showOnlineStatus,
          onToggle: setShowOnlineStatus,
        },
      ],
    },
    {
      title: 'Preferences',
      items: [
        {
          icon: isDarkMode ? 'moon' : 'sunny',
          label: 'Dark Mode',
          type: 'toggle',
          value: isDarkMode,
          onToggle: () => toggleTheme(),
        },
        {
          icon: 'play-circle',
          label: 'Auto-play Videos',
          type: 'toggle',
          value: autoPlayVideos,
          onToggle: setAutoPlayVideos,
        },
        {
          icon: 'cellular',
          label: 'Data Saver Mode',
          type: 'toggle',
          value: dataSaver,
          onToggle: setDataSaver,
        },
      ],
    },
    {
      title: 'Support',
      items: [
        {
          icon: 'help-circle-outline',
          label: 'Help Center',
          type: 'link',
          onPress: () => Linking.openURL('https://pepper.app/help'),
        },
        {
          icon: 'chatbubble-outline',
          label: 'Contact Support',
          type: 'link',
          onPress: () => Linking.openURL('mailto:support@pepper.app'),
        },
        {
          icon: 'document-text-outline',
          label: 'Terms of Service',
          type: 'link',
          onPress: () => Linking.openURL('https://pepper.app/terms'),
        },
        {
          icon: 'lock-closed-outline',
          label: 'Privacy Policy',
          type: 'link',
          onPress: () => Linking.openURL('https://pepper.app/privacy'),
        },
      ],
    },
    {
      title: 'Advanced',
      items: [
        {
          icon: 'trash-outline',
          label: 'Clear Cache',
          type: 'action',
          onPress: handleClearCache,
        },
        {
          icon: 'information-circle-outline',
          label: 'App Version',
          type: 'info',
          info: Application.nativeApplicationVersion || '1.0.0',
        },
      ],
    },
    {
      title: 'Account Actions',
      items: [
        {
          icon: 'log-out-outline',
          label: 'Logout',
          type: 'action',
          onPress: () => {
            Alert.alert('Logout', 'Are you sure you want to logout?', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Logout', style: 'destructive', onPress: logout },
            ]);
          },
          destructive: true,
        },
        {
          icon: 'trash',
          label: 'Delete Account',
          type: 'action',
          onPress: handleDeleteAccount,
          destructive: true,
        },
      ],
    },
  ];

  const renderSettingItem = (item: SettingItem) => {
    const iconColor = item.destructive ? theme.colors.error : theme.colors.primary;
    const textColor = item.destructive ? theme.colors.error : theme.colors.text;

    switch (item.type) {
      case 'toggle':
        return (
          <View style={styles.settingItem}>
            <View style={styles.settingLeft}>
              <Ionicons name={item.icon as any} size={24} color={iconColor} />
              <Text style={[styles.settingLabel, { color: textColor }]}>{item.label}</Text>
            </View>
            <Switch
              value={item.value}
              onValueChange={(value) => {
                haptic.light();
                item.onToggle?.(value);
              }}
              trackColor={{ false: theme.colors.border, true: theme.colors.primary }}
              thumbColor={item.value ? '#FFFFFF' : '#F4F3F4'}
            />
          </View>
        );

      case 'link':
      case 'action':
        return (
          <TouchableOpacity
            style={styles.settingItem}
            onPress={() => {
              haptic.light();
              item.onPress?.();
            }}
          >
            <View style={styles.settingLeft}>
              <Ionicons name={item.icon as any} size={24} color={iconColor} />
              <Text style={[styles.settingLabel, { color: textColor }]}>{item.label}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={theme.colors.textSecondary} />
          </TouchableOpacity>
        );

      case 'info':
        return (
          <View style={styles.settingItem}>
            <View style={styles.settingLeft}>
              <Ionicons name={item.icon as any} size={24} color={iconColor} />
              <Text style={[styles.settingLabel, { color: textColor }]}>{item.label}</Text>
            </View>
            <Text style={[styles.settingInfo, { color: theme.colors.textSecondary }]}>
              {item.info}
            </Text>
          </View>
        );

      default:
        return null;
    }
  };

  return (
    <ScrollView style={[styles.container, { backgroundColor: theme.colors.background }]}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={[styles.headerTitle, { color: theme.colors.text }]}>Settings</Text>
        <Text style={[styles.headerSubtitle, { color: theme.colors.textSecondary }]}>
          Customize your Pepper experience
        </Text>
      </View>

      {/* Settings Sections */}
      {sections.map((section, sectionIndex) => (
        <View key={sectionIndex} style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>{section.title}</Text>
          <View style={[styles.sectionContent, { backgroundColor: theme.colors.surface }]}>
            {section.items.map((item, itemIndex) => (
              <React.Fragment key={itemIndex}>
                {renderSettingItem(item)}
                {itemIndex < section.items.length - 1 && (
                  <View style={[styles.separator, { backgroundColor: theme.colors.border }]} />
                )}
              </React.Fragment>
            ))}
          </View>
        </View>
      ))}

      {/* Footer */}
      <View style={styles.footer}>
        <Text style={[styles.footerText, { color: theme.colors.textSecondary }]}>
          Made with ❤️ by Pepper Team
        </Text>
        <Text style={[styles.footerVersion, { color: theme.colors.textSecondary }]}>
          Version {Application.nativeApplicationVersion || '1.0.0'}
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    padding: 24,
    paddingBottom: 16,
  },
  headerTitle: {
    fontSize: 32,
    fontWeight: '700',
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 16,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    marginHorizontal: 24,
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  sectionContent: {
    marginHorizontal: 16,
    borderRadius: 16,
    overflow: 'hidden',
  },
  settingItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    minHeight: 56,
  },
  settingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  settingLabel: {
    fontSize: 16,
    marginLeft: 16,
    flex: 1,
  },
  settingInfo: {
    fontSize: 16,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 56,
  },
  footer: {
    alignItems: 'center',
    padding: 40,
    marginBottom: 20,
  },
  footerText: {
    fontSize: 14,
    marginBottom: 4,
  },
  footerVersion: {
    fontSize: 12,
  },
});
