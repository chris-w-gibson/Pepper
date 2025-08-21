import React, { useRef, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Animated,
  Dimensions,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../../contexts/ThemeContext';
import { useAuth } from '../../contexts/AuthContext';
import { Avatar } from '../common/Avatar';
import { PersonaBadge } from '../badges/PersonaBadge';
import { BadgeShowcase } from '../badges/BadgeShowcase';
import { SparkJourney } from './SparkJourney';
import { DrawerStats } from './DrawerStats';
import { PepperBalance } from '../pepper/PepperBalance';
import type { UserProfile } from '@pepper/shared/types/user';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

interface Props {
  visible: boolean;
  onClose: () => void;
  userProfile: UserProfile;
}

export function AvatarDrawer({ visible, onClose, userProfile }: Props) {
  const { theme } = useTheme();
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'journey' | 'badges' | 'stats'>('journey');
  
  const slideAnim = useRef(new Animated.Value(-SCREEN_WIDTH * 0.85)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.spring(slideAnim, {
          toValue: 0,
          tension: 50,
          friction: 8,
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: -SCREEN_WIDTH * 0.85,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 0,
          duration: 300,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible]);

  const renderHeader = () => (
    <LinearGradient
      colors={[theme.colors.primary + '20', 'transparent']}
      style={styles.header}
    >
      <View style={styles.profileSection}>
        <Avatar size={80} uri={userProfile.photoUrl} />
        <View style={styles.profileInfo}>
          <View style={styles.nameRow}>
            <Text style={[styles.name, { color: theme.colors.text }]}>
              {userProfile.name}
            </Text>
            {userProfile.isVerified && (
              <Ionicons name="checkmark-circle" size={20} color={theme.colors.primary} />
            )}
          </View>
          <PersonaBadge
            type={userProfile.persona.currentType}
            size="small"
            style={styles.personaBadge}
          />
        </View>
      </View>

      <View style={styles.quickStats}>
        <View style={styles.statItem}>
          <Text style={[styles.statValue, { color: theme.colors.text }]}>
            {userProfile.stats.sparkScore}
          </Text>
          <Text style={[styles.statLabel, { color: theme.colors.textSecondary }]}>
            Spark Score
          </Text>
        </View>
        <View style={[styles.statDivider, { backgroundColor: theme.colors.border }]} />
        <View style={styles.statItem}>
          <Text style={[styles.statValue, { color: theme.colors.text }]}>
            {userProfile.stats.totalDates}
          </Text>
          <Text style={[styles.statLabel, { color: theme.colors.textSecondary }]}>
            Dates
          </Text>
        </View>
        <View style={[styles.statDivider, { backgroundColor: theme.colors.border }]} />
        <View style={styles.statItem}>
          <PepperBalance size="small" />
          <Text style={[styles.statLabel, { color: theme.colors.textSecondary }]}>
            Balance
          </Text>
        </View>
      </View>
    </LinearGradient>
  );

  const renderTabs = () => (
    <View style={[styles.tabs, { borderBottomColor: theme.colors.border }]}>
      <TouchableOpacity
        style={[
          styles.tab,
          activeTab === 'journey' && styles.activeTab,
        ]}
        onPress={() => setActiveTab('journey')}
      >
        <Text
          style={[
            styles.tabText,
            { color: activeTab === 'journey' ? theme.colors.primary : theme.colors.textSecondary },
          ]}
        >
          Spark Journey
        </Text>
      </TouchableOpacity>
      
      <TouchableOpacity
        style={[
          styles.tab,
          activeTab === 'badges' && styles.activeTab,
        ]}
        onPress={() => setActiveTab('badges')}
      >
        <Text
          style={[
            styles.tabText,
            { color: activeTab === 'badges' ? theme.colors.primary : theme.colors.textSecondary },
          ]}
        >
          Badges
        </Text>
      </TouchableOpacity>
      
      <TouchableOpacity
        style={[
          styles.tab,
          activeTab === 'stats' && styles.activeTab,
        ]}
        onPress={() => setActiveTab('stats')}
      >
        <Text
          style={[
            styles.tabText,
            { color: activeTab === 'stats' ? theme.colors.primary : theme.colors.textSecondary },
          ]}
        >
          Stats
        </Text>
      </TouchableOpacity>
    </View>
  );

  const renderContent = () => {
    switch (activeTab) {
      case 'journey':
        return <SparkJourney userProfile={userProfile} />;
      case 'badges':
        return <BadgeShowcase badges={userProfile.badges} />;
      case 'stats':
        return <DrawerStats stats={userProfile.stats} />;
    }
  };

  const renderFooter = () => (
    <View style={[styles.footer, { borderTopColor: theme.colors.border }]}>
      <TouchableOpacity
        style={[styles.footerButton, { backgroundColor: theme.colors.surface }]}
        onPress={() => {/* Navigate to settings */}}
      >
        <Ionicons name="settings-outline" size={20} color={theme.colors.text} />
        <Text style={[styles.footerButtonText, { color: theme.colors.text }]}>
          Settings
        </Text>
      </TouchableOpacity>
      
      <TouchableOpacity
        style={[styles.footerButton, { backgroundColor: theme.colors.surface }]}
        onPress={() => {/* Navigate to edit profile */}}
      >
        <Ionicons name="create-outline" size={20} color={theme.colors.text} />
        <Text style={[styles.footerButtonText, { color: theme.colors.text }]}>
          Edit Profile
        </Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <Modal
      transparent
      visible={visible}
      animationType="none"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        <Animated.View
          style={[
            styles.backdrop,
            {
              opacity: fadeAnim,
            },
          ]}
        >
          <TouchableOpacity
            style={StyleSheet.absoluteFillObject}
            activeOpacity={1}
            onPress={onClose}
          />
        </Animated.View>

        <Animated.View
          style={[
            styles.drawer,
            {
              transform: [{ translateX: slideAnim }],
              backgroundColor: theme.colors.background,
            },
          ]}
        >
          <SafeAreaView style={styles.safeArea} edges={['top', 'left']}>
            <TouchableOpacity
              style={styles.closeButton}
              onPress={onClose}
            >
              <Ionicons name="close" size={24} color={theme.colors.text} />
            </TouchableOpacity>

            {renderHeader()}
            {renderTabs()}
            
            <ScrollView
              style={styles.content}
              contentContainerStyle={styles.contentContainer}
              showsVerticalScrollIndicator={false}
            >
              {renderContent()}
            </ScrollView>

            {renderFooter()}
          </SafeAreaView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  drawer: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: SCREEN_WIDTH * 0.85,
    shadowColor: '#000',
    shadowOffset: { width: 2, height: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 10,
  },
  safeArea: {
    flex: 1,
  },
  closeButton: {
    position: 'absolute',
    top: 16,
    right: 16,
    zIndex: 10,
    padding: 8,
  },
  header: {
    paddingTop: 60,
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  profileSection: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
  },
  profileInfo: {
    marginLeft: 16,
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  name: {
    fontSize: 22,
    fontWeight: '600',
  },
  personaBadge: {
    marginTop: 8,
  },
  quickStats: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  statItem: {
    alignItems: 'center',
    flex: 1,
  },
  statValue: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
  },
  statDivider: {
    width: 1,
    height: 30,
  },
  tabs: {
    flexDirection: 'row',
    borderBottomWidth: 1,
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
  },
  activeTab: {
    borderBottomWidth: 2,
    borderBottomColor: '#FF6B6B',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '500',
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: 20,
  },
  footer: {
    flexDirection: 'row',
    padding: 16,
    gap: 12,
    borderTopWidth: 1,
  },
  footerButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 8,
  },
  footerButtonText: {
    fontSize: 14,
    fontWeight: '500',
  },
});