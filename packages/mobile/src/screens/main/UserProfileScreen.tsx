import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  ActivityIndicator,
  Alert,
  Share,
  Platform,
} from 'react-native';
import { useRoute, useNavigation, RouteProp } from '@react-navigation/native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import BottomSheet from '@gorhom/bottom-sheet';
import { useTheme } from '@/contexts/ThemeContext';
import { CachedImage } from '@/components/common/CachedImage';
import { Badge } from '@/components/common/Badge';
import { apiClient } from '@/services/api';
import { useLocation } from '@/hooks/useLocation';
import type { User } from '@/types';
import { DATING_TYPE_COLORS, DATING_TYPE_LABELS } from '@/constants';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

type UserProfileScreenRouteProp = RouteProp<{ UserProfile: { userId: string } }, 'UserProfile'>;

interface UserProfileData extends User {
  profile: {
    bio?: string;
    interests?: string[];
    photoUrls?: string[];
    location?: {
      city?: string;
      country?: string;
    };
    lastActive?: string;
    joinDate?: string;
    verified?: boolean;
    profileViews?: number;
    totalMatches?: number;
    responseRate?: number;
    responseTime?: string;
  };
  distance?: number;
  mutualInterests?: string[];
  isFollowing?: boolean;
  isBlocked?: boolean;
}

export function UserProfileScreen() {
  const { theme } = useTheme();
  const route = useRoute<UserProfileScreenRouteProp>();
  const navigation = useNavigation();
  const queryClient = useQueryClient();
  const bottomSheetRef = useRef<BottomSheet>(null);
  const { location, formatDistance } = useLocation();

  const [currentPhotoIndex, setCurrentPhotoIndex] = useState(0);
  const [showAllInterests, setShowAllInterests] = useState(false);

  const { userId } = route.params;

  // Fetch user profile
  const { data: userProfile, isLoading } = useQuery({
    queryKey: ['userProfile', userId],
    queryFn: async () => {
      const response = await apiClient.request({
        method: 'GET',
        url: `/users/${userId}`,
      });
      return response.data as UserProfileData;
    },
  });

  // Follow/unfollow mutation
  const followMutation = useMutation({
    mutationFn: async (isFollowing: boolean) => {
      const method = isFollowing ? 'DELETE' : 'POST';
      return apiClient.request({
        method,
        url: `/users/${userId}/follow`,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['userProfile', userId] });
    },
  });

  // Block/unblock mutation
  const blockMutation = useMutation({
    mutationFn: async (isBlocked: boolean) => {
      const method = isBlocked ? 'DELETE' : 'POST';
      return apiClient.request({
        method,
        url: `/users/${userId}/block`,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['userProfile', userId] });
      if (!userProfile?.isBlocked) {
        Alert.alert('User Blocked', 'You will no longer see this user in your feed.');
        navigation.goBack();
      }
    },
  });

  // Report user mutation
  const reportMutation = useMutation({
    mutationFn: async (reason: string) => {
      return apiClient.request({
        method: 'POST',
        url: `/users/${userId}/report`,
        data: { reason },
      });
    },
    onSuccess: () => {
      Alert.alert('Report Submitted', 'Thank you for your report. We will review it shortly.');
      bottomSheetRef.current?.close();
    },
  });

  const handleSendMessage = () => {
    navigation.navigate('Chat' as any, {
      userId,
      userName: userProfile?.username,
    });
  };

  const handleFollow = () => {
    if (userProfile?.isFollowing !== undefined) {
      followMutation.mutate(userProfile.isFollowing);
    }
  };

  const handleShare = async () => {
    try {
      await Share.share({
        message: `Check out ${userProfile?.username}'s profile on Pepper!`,
        url: `https://pepper.app/user/${userId}`,
      });
    } catch (error) {
      console.error('Error sharing profile:', error);
    }
  };

  const handleReport = () => {
    bottomSheetRef.current?.expand();
  };

  const handleBlock = () => {
    Alert.alert(
      userProfile?.isBlocked ? 'Unblock User' : 'Block User',
      userProfile?.isBlocked
        ? 'Are you sure you want to unblock this user?'
        : 'Are you sure you want to block this user? You will no longer see each other.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: userProfile?.isBlocked ? 'Unblock' : 'Block',
          style: 'destructive',
          onPress: () => blockMutation.mutate(userProfile?.isBlocked || false),
        },
      ],
    );
  };

  const calculateAge = (birthDate?: string) => {
    if (!birthDate) return null;
    const today = new Date();
    const birth = new Date(birthDate);
    let age = today.getFullYear() - birth.getFullYear();
    const monthDiff = today.getMonth() - birth.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
      age--;
    }
    return age;
  };

  const calculateDistance = () => {
    if (!location || !userProfile?.profile.location) return null;
    // This would need actual coordinates from the backend
    // For now, return the pre-calculated distance
    return userProfile.distance;
  };

  if (isLoading) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  if (!userProfile) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: theme.colors.background }]}>
        <Text style={[styles.errorText, { color: theme.colors.textSecondary }]}>
          User not found
        </Text>
      </View>
    );
  }

  const photos = userProfile.profile.photoUrls || [];
  const interests = userProfile.profile.interests || [];
  const displayedInterests = showAllInterests ? interests : interests.slice(0, 6);
  const age = calculateAge(userProfile.birthDate);
  const distance = calculateDistance();

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <ScrollView bounces={false}>
        {/* Photo Gallery */}
        <View style={styles.photoContainer}>
          {photos.length > 0 ? (
            <>
              <CachedImage
                uri={photos[currentPhotoIndex]}
                style={styles.mainPhoto}
                placeholder={
                  <View
                    style={[styles.photoPlaceholder, { backgroundColor: theme.colors.surface }]}
                  >
                    <Ionicons name="person" size={64} color={theme.colors.textSecondary} />
                  </View>
                }
              />

              {/* Photo dots indicator */}
              {photos.length > 1 && (
                <View style={styles.photoIndicator}>
                  {photos.map((_, index) => (
                    <View
                      key={index}
                      style={[
                        styles.photoDot,
                        {
                          backgroundColor:
                            index === currentPhotoIndex ? '#FFFFFF' : 'rgba(255, 255, 255, 0.5)',
                        },
                      ]}
                    />
                  ))}
                </View>
              )}

              {/* Photo navigation */}
              {photos.length > 1 && (
                <>
                  <TouchableOpacity
                    style={[styles.photoNav, styles.photoNavLeft]}
                    onPress={() => setCurrentPhotoIndex(Math.max(0, currentPhotoIndex - 1))}
                    disabled={currentPhotoIndex === 0}
                  />
                  <TouchableOpacity
                    style={[styles.photoNav, styles.photoNavRight]}
                    onPress={() =>
                      setCurrentPhotoIndex(Math.min(photos.length - 1, currentPhotoIndex + 1))
                    }
                    disabled={currentPhotoIndex === photos.length - 1}
                  />
                </>
              )}

              {/* Gradient overlay */}
              <LinearGradient
                colors={['transparent', 'rgba(0,0,0,0.6)']}
                style={styles.photoGradient}
              />
            </>
          ) : (
            <View style={[styles.photoPlaceholder, { backgroundColor: theme.colors.surface }]}>
              <Ionicons name="person" size={64} color={theme.colors.textSecondary} />
            </View>
          )}

          {/* Back button */}
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
          </TouchableOpacity>

          {/* Action buttons */}
          <View style={styles.topActions}>
            <TouchableOpacity style={styles.actionButton} onPress={handleShare}>
              <Ionicons name="share-outline" size={24} color="#FFFFFF" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionButton} onPress={handleReport}>
              <Ionicons name="flag-outline" size={24} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Profile Info */}
        <View style={styles.profileContent}>
          {/* Name and basic info */}
          <View style={styles.headerSection}>
            <View style={styles.nameRow}>
              <Text style={[styles.name, { color: theme.colors.text }]}>
                {userProfile.username}
              </Text>
              {age && (
                <Text style={[styles.age, { color: theme.colors.textSecondary }]}>, {age}</Text>
              )}
              {userProfile.profile.verified && (
                <Ionicons
                  name="checkmark-circle"
                  size={20}
                  color={theme.colors.primary}
                  style={styles.verifiedIcon}
                />
              )}
            </View>

            {/* Location and distance */}
            {(userProfile.profile.location?.city || distance) && (
              <View style={styles.locationRow}>
                <Ionicons name="location-outline" size={16} color={theme.colors.textSecondary} />
                <Text style={[styles.location, { color: theme.colors.textSecondary }]}>
                  {userProfile.profile.location?.city}
                  {distance && ` • ${formatDistance(distance)}`}
                </Text>
              </View>
            )}

            {/* Dating type */}
            {userProfile.datingType && (
              <View style={styles.badgeRow}>
                <Badge
                  label={DATING_TYPE_LABELS[userProfile.datingType]}
                  color={DATING_TYPE_COLORS[userProfile.datingType]}
                />
              </View>
            )}
          </View>

          {/* Bio */}
          {userProfile.profile.bio && (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>About</Text>
              <Text style={[styles.bio, { color: theme.colors.text }]}>
                {userProfile.profile.bio}
              </Text>
            </View>
          )}

          {/* Interests */}
          {interests.length > 0 && (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Interests</Text>
              <View style={styles.interestsGrid}>
                {displayedInterests.map((interest, index) => {
                  const isMutual = userProfile.mutualInterests?.includes(interest);
                  return (
                    <View
                      key={index}
                      style={[
                        styles.interestChip,
                        {
                          backgroundColor: isMutual ? theme.colors.primary : theme.colors.surface,
                          borderColor: isMutual ? theme.colors.primary : theme.colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.interestText,
                          { color: isMutual ? '#FFFFFF' : theme.colors.text },
                        ]}
                      >
                        {interest}
                      </Text>
                    </View>
                  );
                })}
              </View>

              {interests.length > 6 && (
                <TouchableOpacity
                  onPress={() => setShowAllInterests(!showAllInterests)}
                  style={styles.showMoreButton}
                >
                  <Text style={[styles.showMoreText, { color: theme.colors.primary }]}>
                    {showAllInterests ? 'Show Less' : `Show ${interests.length - 6} More`}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* Profile stats */}
          <View style={styles.statsSection}>
            <View style={styles.statItem}>
              <Text style={[styles.statValue, { color: theme.colors.text }]}>
                {userProfile.profile.totalMatches || 0}
              </Text>
              <Text style={[styles.statLabel, { color: theme.colors.textSecondary }]}>Matches</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={[styles.statValue, { color: theme.colors.text }]}>
                {userProfile.profile.responseRate || 0}%
              </Text>
              <Text style={[styles.statLabel, { color: theme.colors.textSecondary }]}>
                Response Rate
              </Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={[styles.statValue, { color: theme.colors.text }]}>
                {userProfile.profile.responseTime || 'N/A'}
              </Text>
              <Text style={[styles.statLabel, { color: theme.colors.textSecondary }]}>
                Avg Response
              </Text>
            </View>
          </View>

          {/* Action buttons */}
          <View style={styles.actionSection}>
            <TouchableOpacity
              style={[styles.primaryButton, { backgroundColor: theme.colors.primary }]}
              onPress={handleSendMessage}
            >
              <Ionicons name="chatbubble" size={20} color="#FFFFFF" />
              <Text style={styles.primaryButtonText}>Send Message</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.secondaryButton,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                },
              ]}
              onPress={handleFollow}
            >
              <Ionicons
                name={userProfile.isFollowing ? 'person-remove' : 'person-add'}
                size={20}
                color={theme.colors.primary}
              />
              <Text style={[styles.secondaryButtonText, { color: theme.colors.primary }]}>
                {userProfile.isFollowing ? 'Unfollow' : 'Follow'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Additional info */}
          <View style={styles.additionalInfo}>
            <Text style={[styles.infoText, { color: theme.colors.textSecondary }]}>
              Member since {new Date(userProfile.profile.joinDate || '').toLocaleDateString()}
            </Text>
            {userProfile.profile.lastActive && (
              <Text style={[styles.infoText, { color: theme.colors.textSecondary }]}>
                Last active {userProfile.profile.lastActive}
              </Text>
            )}
          </View>
        </View>
      </ScrollView>

      {/* Report Bottom Sheet */}
      <BottomSheet
        ref={bottomSheetRef}
        index={-1}
        snapPoints={['50%']}
        backgroundStyle={{ backgroundColor: theme.colors.surface }}
        handleIndicatorStyle={{ backgroundColor: theme.colors.border }}
      >
        <View style={styles.bottomSheetContent}>
          <Text style={[styles.bottomSheetTitle, { color: theme.colors.text }]}>Report User</Text>
          <Text style={[styles.bottomSheetSubtitle, { color: theme.colors.textSecondary }]}>
            Why are you reporting this user?
          </Text>

          {['Inappropriate content', 'Fake profile', 'Harassment', 'Spam', 'Other'].map(
            (reason) => (
              <TouchableOpacity
                key={reason}
                style={[styles.reportOption, { backgroundColor: theme.colors.background }]}
                onPress={() => reportMutation.mutate(reason)}
              >
                <Text style={[styles.reportOptionText, { color: theme.colors.text }]}>
                  {reason}
                </Text>
                <Ionicons name="chevron-forward" size={20} color={theme.colors.textSecondary} />
              </TouchableOpacity>
            ),
          )}

          <TouchableOpacity
            style={[styles.blockButton, { backgroundColor: theme.colors.error }]}
            onPress={handleBlock}
          >
            <Text style={styles.blockButtonText}>
              {userProfile.isBlocked ? 'Unblock User' : 'Block User'}
            </Text>
          </TouchableOpacity>
        </View>
      </BottomSheet>
    </View>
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
  },
  errorText: {
    fontSize: 16,
  },
  photoContainer: {
    height: SCREEN_HEIGHT * 0.6,
    position: 'relative',
  },
  mainPhoto: {
    width: '100%',
    height: '100%',
  },
  photoPlaceholder: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  photoIndicator: {
    position: 'absolute',
    bottom: 20,
    alignSelf: 'center',
    flexDirection: 'row',
  },
  photoDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginHorizontal: 4,
  },
  photoNav: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: '30%',
  },
  photoNavLeft: {
    left: 0,
  },
  photoNavRight: {
    right: 0,
  },
  photoGradient: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 150,
  },
  backButton: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 50 : 30,
    left: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  topActions: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 50 : 30,
    right: 20,
    flexDirection: 'row',
  },
  actionButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 10,
  },
  profileContent: {
    padding: 20,
  },
  headerSection: {
    marginBottom: 24,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  name: {
    fontSize: 28,
    fontWeight: '700',
  },
  age: {
    fontSize: 24,
  },
  verifiedIcon: {
    marginLeft: 8,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  location: {
    fontSize: 16,
    marginLeft: 4,
  },
  badgeRow: {
    flexDirection: 'row',
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 12,
  },
  bio: {
    fontSize: 16,
    lineHeight: 24,
  },
  interestsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -6,
  },
  interestChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    margin: 6,
    borderWidth: 1,
  },
  interestText: {
    fontSize: 14,
  },
  showMoreButton: {
    marginTop: 12,
  },
  showMoreText: {
    fontSize: 14,
    fontWeight: '600',
  },
  statsSection: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 20,
    marginBottom: 24,
  },
  statItem: {
    alignItems: 'center',
    flex: 1,
  },
  statValue: {
    fontSize: 24,
    fontWeight: '700',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 14,
  },
  statDivider: {
    width: 1,
    backgroundColor: '#E0E0E0',
    marginVertical: 8,
  },
  actionSection: {
    marginBottom: 24,
  },
  primaryButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    borderRadius: 24,
    marginBottom: 12,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  secondaryButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    borderRadius: 24,
    borderWidth: 2,
  },
  secondaryButtonText: {
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  additionalInfo: {
    alignItems: 'center',
    paddingBottom: 20,
  },
  infoText: {
    fontSize: 14,
    marginBottom: 4,
  },
  bottomSheetContent: {
    padding: 20,
  },
  bottomSheetTitle: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 8,
  },
  bottomSheetSubtitle: {
    fontSize: 16,
    marginBottom: 20,
  },
  reportOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    marginBottom: 8,
  },
  reportOptionText: {
    fontSize: 16,
  },
  blockButton: {
    padding: 16,
    borderRadius: 24,
    alignItems: 'center',
    marginTop: 20,
  },
  blockButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
});
