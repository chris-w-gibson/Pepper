import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  RefreshControl,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';
import { Avatar } from '@/components/common/Avatar';
import { Badge } from '@/components/common/Badge';
import { apiClient } from '@/services/api';
import { DATING_TYPE_COLORS, DATING_TYPE_LABELS } from '@/constants';
import { format } from 'date-fns';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { MainStackParamList } from '@/navigation/types';

type NavigationProp = NativeStackNavigationProp<MainStackParamList>;

interface ProfileStats {
  totalMatches: number;
  totalReviews: number;
  averageRating: number;
  profileViews: number;
  messagesSent: number;
  longestStreak: number;
}

export function ProfileScreen() {
  const { theme } = useTheme();
  const { user, logout } = useAuth();
  const navigation = useNavigation<NavigationProp>();
  const [refreshing, setRefreshing] = useState(false);

  // Fetch profile data
  const {
    data: profileData,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['profile', user?.id],
    queryFn: async () => {
      const [profileRes, statsRes, badgesRes] = await Promise.all([
        apiClient.getProfile(),
        apiClient.request({ method: 'GET', url: '/profile/stats' }),
        apiClient.request({ method: 'GET', url: '/profile/badges' }),
      ]);

      return {
        profile: profileRes.data,
        stats: statsRes.data as ProfileStats,
        badges: badgesRes.data.badges,
      };
    },
  });

  const profile = profileData?.profile;
  const stats = profileData?.stats;
  const badges = profileData?.badges || [];

  const onRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  const handleEditProfile = () => {
    navigation.navigate('EditProfile');
  };

  const handleSettings = () => {
    navigation.navigate('Settings');
  };

  const handleUpgradeToPepperPlus = () => {
    Alert.alert(
      'Upgrade to Pepper+',
      'Get unlimited likes, see who liked you, and more premium features!',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Upgrade', onPress: () => console.log('Navigate to subscription') },
      ],
    );
  };

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: logout },
    ]);
  };

  const renderStat = (label: string, value: string | number, icon: string) => (
    <View style={styles.statItem}>
      <Ionicons name={icon as any} size={24} color={theme.colors.primary} />
      <Text style={[styles.statValue, { color: theme.colors.text }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: theme.colors.textSecondary }]}>{label}</Text>
    </View>
  );

  const renderBadge = (badge: any, _index: number) => (
    <View key={badge.id} style={styles.badgeItem}>
      {badge.iconUrl ? (
        <Image source={{ uri: badge.iconUrl }} style={styles.badgeIcon} />
      ) : (
        <View style={[styles.badgeIconPlaceholder, { backgroundColor: theme.colors.primary }]}>
          <Ionicons name="trophy" size={24} color="#FFFFFF" />
        </View>
      )}
      <Text style={[styles.badgeName, { color: theme.colors.text }]}>{badge.name}</Text>
      <Text style={[styles.badgeDate, { color: theme.colors.textSecondary }]}>
        {format(new Date(badge.awardedAt), 'MMM d, yyyy')}
      </Text>
    </View>
  );

  if (isLoading) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  if (error || !profile) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: theme.colors.background }]}>
        <Text style={[styles.errorText, { color: theme.colors.text }]}>Failed to load profile</Text>
        <TouchableOpacity style={styles.retryButton} onPress={() => refetch()}>
          <Text style={[styles.retryText, { color: theme.colors.primary }]}>Try Again</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const primaryPhoto = profile.profile?.photoUrls?.[0];
  const completenessPercentage = profile.profileCompleteness || 0;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={theme.colors.primary}
        />
      }
    >
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={handleSettings} style={styles.headerButton}>
          <Ionicons name="settings-outline" size={24} color={theme.colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.colors.text }]}>Profile</Text>
        <TouchableOpacity onPress={handleEditProfile} style={styles.headerButton}>
          <Ionicons name="create-outline" size={24} color={theme.colors.text} />
        </TouchableOpacity>
      </View>

      {/* Profile Section */}
      <View style={styles.profileSection}>
        <Avatar
          uri={primaryPhoto}
          name={profile.username}
          size="xlarge"
          showBorder={profile.isPepperPlus}
          borderColor="#FFD700"
        />

        <View style={styles.profileInfo}>
          <View style={styles.nameRow}>
            <Text style={[styles.name, { color: theme.colors.text }]}>{profile.username}</Text>
            {profile.isVerified && <Ionicons name="checkmark-circle" size={24} color="#4ECDC4" />}
          </View>

          {profile.datingType && (
            <View
              style={[
                styles.datingTypeBadge,
                { backgroundColor: DATING_TYPE_COLORS[profile.datingType] },
              ]}
            >
              <Text style={styles.datingTypeText}>{DATING_TYPE_LABELS[profile.datingType]}</Text>
            </View>
          )}

          <View style={styles.pepperBalance}>
            <Ionicons name="flame" size={20} color="#FFE66D" />
            <Text style={[styles.pepperCount, { color: theme.colors.text }]}>
              {profile.pepperBalance} Peppers
            </Text>
          </View>
        </View>

        {/* Profile Completeness */}
        <View style={styles.completenessContainer}>
          <Text style={[styles.completenessText, { color: theme.colors.textSecondary }]}>
            Profile {completenessPercentage}% Complete
          </Text>
          <View style={[styles.completenessBar, { backgroundColor: theme.colors.border }]}>
            <View
              style={[
                styles.completenessProgress,
                {
                  width: `${completenessPercentage}%`,
                  backgroundColor: theme.colors.primary,
                },
              ]}
            />
          </View>
        </View>
      </View>

      {/* Pepper+ Banner */}
      {!profile.isPepperPlus && (
        <TouchableOpacity onPress={handleUpgradeToPepperPlus} activeOpacity={0.9}>
          <LinearGradient
            colors={['#FFD700', '#FFA500']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.pepperPlusBanner}
          >
            <View style={styles.pepperPlusContent}>
              <Ionicons name="star" size={32} color="#FFFFFF" />
              <View style={styles.pepperPlusText}>
                <Text style={styles.pepperPlusTitle}>Upgrade to Pepper+</Text>
                <Text style={styles.pepperPlusSubtitle}>
                  Unlock premium features and boost your profile
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={24} color="#FFFFFF" />
          </LinearGradient>
        </TouchableOpacity>
      )}

      {/* Stats Section */}
      <View style={[styles.section, { backgroundColor: theme.colors.surface }]}>
        <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Your Stats</Text>
        <View style={styles.statsGrid}>
          {renderStat('Matches', stats?.totalMatches || 0, 'heart')}
          {renderStat('Reviews', stats?.totalReviews || 0, 'star')}
          {renderStat('Rating', stats?.averageRating?.toFixed(1) || '0.0', 'star-half')}
          {renderStat('Profile Views', stats?.profileViews || 0, 'eye')}
          {renderStat('Messages', stats?.messagesSent || 0, 'chatbubbles')}
          {renderStat('Best Streak', `${stats?.longestStreak || 0}d`, 'flame')}
        </View>
      </View>

      {/* Badges Section */}
      {badges.length > 0 && (
        <View style={[styles.section, { backgroundColor: theme.colors.surface }]}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
            Badges ({badges.length})
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.badgesRow}>{badges.map(renderBadge)}</View>
          </ScrollView>
        </View>
      )}

      {/* Bio Section */}
      <View style={[styles.section, { backgroundColor: theme.colors.surface }]}>
        <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>About</Text>
        <Text style={[styles.bio, { color: theme.colors.text }]}>
          {profile.profile?.bio || 'No bio yet. Add one to tell others about yourself!'}
        </Text>
        {profile.profile?.interests && profile.profile.interests.length > 0 && (
          <View style={styles.interests}>
            {profile.profile.interests.map((interest: string, index: number) => (
              <Badge
                key={index}
                label={interest}
                variant="secondary"
                size="small"
                style={styles.interestBadge}
              />
            ))}
          </View>
        )}
      </View>

      {/* Actions */}
      <View style={styles.actions}>
        <TouchableOpacity
          style={[styles.actionButton, { backgroundColor: theme.colors.surface }]}
          onPress={() => console.log('Share profile')}
        >
          <Ionicons name="share-outline" size={24} color={theme.colors.primary} />
          <Text style={[styles.actionText, { color: theme.colors.text }]}>Share Profile</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionButton, { backgroundColor: theme.colors.surface }]}
          onPress={() => console.log('View as others')}
        >
          <Ionicons name="eye-outline" size={24} color={theme.colors.primary} />
          <Text style={[styles.actionText, { color: theme.colors.text }]}>Preview</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionButton, { backgroundColor: theme.colors.surface }]}
          onPress={handleLogout}
        >
          <Ionicons name="log-out-outline" size={24} color={theme.colors.error} />
          <Text style={[styles.actionText, { color: theme.colors.error }]}>Logout</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerButton: {
    padding: 8,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '600',
  },
  profileSection: {
    alignItems: 'center',
    padding: 24,
  },
  profileInfo: {
    alignItems: 'center',
    marginTop: 16,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  name: {
    fontSize: 24,
    fontWeight: '700',
    marginRight: 8,
  },
  datingTypeBadge: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginBottom: 12,
  },
  datingTypeText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  pepperBalance: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  pepperCount: {
    fontSize: 18,
    fontWeight: '600',
    marginLeft: 8,
  },
  completenessContainer: {
    width: '100%',
    marginTop: 24,
  },
  completenessText: {
    fontSize: 14,
    marginBottom: 8,
  },
  completenessBar: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  completenessProgress: {
    height: '100%',
    borderRadius: 4,
  },
  pepperPlusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 16,
    marginVertical: 12,
    padding: 20,
    borderRadius: 16,
  },
  pepperPlusContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  pepperPlusText: {
    marginLeft: 16,
    flex: 1,
  },
  pepperPlusTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  pepperPlusSubtitle: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.9)',
  },
  section: {
    marginHorizontal: 16,
    marginVertical: 8,
    padding: 20,
    borderRadius: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 16,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -8,
  },
  statItem: {
    width: '33.33%',
    paddingHorizontal: 8,
    marginBottom: 20,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 20,
    fontWeight: '700',
    marginTop: 8,
  },
  statLabel: {
    fontSize: 12,
    marginTop: 4,
  },
  badgesRow: {
    flexDirection: 'row',
    paddingRight: 20,
  },
  badgeItem: {
    alignItems: 'center',
    marginRight: 20,
  },
  badgeIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
  },
  badgeIconPlaceholder: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
  },
  badgeName: {
    fontSize: 14,
    fontWeight: '600',
    marginTop: 8,
  },
  badgeDate: {
    fontSize: 12,
    marginTop: 2,
  },
  bio: {
    fontSize: 16,
    lineHeight: 24,
  },
  interests: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 12,
  },
  interestBadge: {
    marginRight: 8,
    marginBottom: 8,
  },
  actions: {
    padding: 16,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  actionText: {
    fontSize: 16,
    fontWeight: '500',
    marginLeft: 12,
  },
  errorText: {
    fontSize: 16,
    marginBottom: 16,
  },
  retryButton: {
    padding: 12,
  },
  retryText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
