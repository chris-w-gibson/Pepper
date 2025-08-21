import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  Image,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/contexts/ThemeContext';
import { haptic } from '@/services/haptics';
import { DATING_TYPE_COLORS, DATING_TYPE_LABELS } from '@/constants';
import type { DiscoveryProfile } from '@/types';

interface ProfilePreviewProps {
  visible: boolean;
  profile: DiscoveryProfile | null;
  onClose: () => void;
  onLike?: () => void;
  onPass?: () => void;
  onSuperLike?: () => void;
}

const { width: screenWidth } = Dimensions.get('window');

export function ProfilePreview({
  visible,
  profile,
  onClose,
  onLike,
  onPass,
  onSuperLike,
}: ProfilePreviewProps) {
  const { theme } = useTheme();
  const [currentPhotoIndex, setCurrentPhotoIndex] = useState(0);
  const [imageLoading, setImageLoading] = useState(true);

  if (!profile) return null;

  const photos = profile.profile.photoUrls || [];
  const interests = profile.profile.interests || [];
  const badges = profile.badges || [];

  const handlePhotoChange = (index: number) => {
    haptic.light();
    setCurrentPhotoIndex(index);
    setImageLoading(true);
  };

  const handleAction = (action: 'like' | 'pass' | 'superlike') => {
    haptic.medium();
    switch (action) {
      case 'like':
        onLike?.();
        break;
      case 'pass':
        onPass?.();
        break;
      case 'superlike':
        onSuperLike?.();
        break;
    }
    onClose();
  };

  const calculateAge = (dateOfBirth: string) => {
    const today = new Date();
    const birthDate = new Date(dateOfBirth);
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    return age;
  };

  const getDatingTypeColor = (type?: string) => {
    return type && type in DATING_TYPE_COLORS
      ? DATING_TYPE_COLORS[type as keyof typeof DATING_TYPE_COLORS]
      : theme.colors.textSecondary;
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
        {/* Header */}
        <View style={[styles.header, { backgroundColor: theme.colors.background }]}>
          <TouchableOpacity style={styles.closeButton} onPress={onClose}>
            <Ionicons name="chevron-down" size={30} color={theme.colors.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: theme.colors.text }]}>
            {profile.user.username}
          </Text>
          <View style={styles.headerRight} />
        </View>

        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Photo Gallery */}
          <View style={styles.photoSection}>
            {photos.length > 0 ? (
              <>
                <View style={styles.mainPhotoContainer}>
                  <Image
                    source={{ uri: photos[currentPhotoIndex] }}
                    style={styles.mainPhoto}
                    onLoadEnd={() => setImageLoading(false)}
                    resizeMode="cover"
                  />
                  {imageLoading && (
                    <View style={styles.photoLoader}>
                      <ActivityIndicator size="large" color={theme.colors.primary} />
                    </View>
                  )}

                  {/* Photo Dots */}
                  {photos.length > 1 && (
                    <View style={styles.photoDots}>
                      {photos.map((_, index) => (
                        <View
                          key={index}
                          style={[
                            styles.dot,
                            {
                              backgroundColor:
                                index === currentPhotoIndex
                                  ? '#FFFFFF'
                                  : 'rgba(255, 255, 255, 0.5)',
                            },
                          ]}
                        />
                      ))}
                    </View>
                  )}
                </View>

                {/* Photo Thumbnails */}
                {photos.length > 1 && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.thumbnailScroll}
                    contentContainerStyle={styles.thumbnailContainer}
                  >
                    {photos.map((photo, index) => (
                      <TouchableOpacity
                        key={index}
                        style={[
                          styles.thumbnail,
                          index === currentPhotoIndex && styles.activeThumbnail,
                        ]}
                        onPress={() => handlePhotoChange(index)}
                      >
                        <Image source={{ uri: photo }} style={styles.thumbnailImage} />
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                )}
              </>
            ) : (
              <View style={[styles.noPhotoContainer, { backgroundColor: theme.colors.surface }]}>
                <Ionicons name="person" size={100} color={theme.colors.textSecondary} />
              </View>
            )}
          </View>

          {/* Basic Info */}
          <View style={styles.infoSection}>
            <View style={styles.nameRow}>
              <Text style={[styles.name, { color: theme.colors.text }]}>
                {profile.user.username}
              </Text>
              <Text style={[styles.age, { color: theme.colors.textSecondary }]}>
                {calculateAge(profile.user.dateOfBirth)}
              </Text>
              {profile.user.isVerified && (
                <Ionicons name="checkmark-circle" size={24} color="#4ECDC4" />
              )}
            </View>

            {profile.user.datingType && (
              <View
                style={[
                  styles.datingTypeBadge,
                  { backgroundColor: getDatingTypeColor(profile.user.datingType) },
                ]}
              >
                <Text style={styles.datingTypeText}>
                  {DATING_TYPE_LABELS[profile.user.datingType] || profile.user.datingType}
                </Text>
              </View>
            )}

            {profile.distance && (
              <View style={styles.distanceRow}>
                <Ionicons name="location-outline" size={16} color={theme.colors.textSecondary} />
                <Text style={[styles.distance, { color: theme.colors.textSecondary }]}>
                  {Math.round(profile.distance)} km away
                </Text>
              </View>
            )}
          </View>

          {/* Bio */}
          {profile.profile.bio && (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>About</Text>
              <Text style={[styles.bio, { color: theme.colors.text }]}>{profile.profile.bio}</Text>
            </View>
          )}

          {/* Interests */}
          {interests.length > 0 && (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Interests</Text>
              <View style={styles.interestsContainer}>
                {interests.map((interest, index) => (
                  <View
                    key={index}
                    style={[styles.interestBadge, { backgroundColor: theme.colors.primary + '20' }]}
                  >
                    <Text style={[styles.interestText, { color: theme.colors.primary }]}>
                      {interest}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Badges */}
          {badges.length > 0 && (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Achievements</Text>
              <View style={styles.badgesContainer}>
                {badges.map((badge) => (
                  <View key={badge.id} style={styles.badge}>
                    {badge.iconUrl ? (
                      <Image source={{ uri: badge.iconUrl }} style={styles.badgeIcon} />
                    ) : (
                      <View
                        style={[
                          styles.badgeIconPlaceholder,
                          { backgroundColor: theme.colors.primary },
                        ]}
                      >
                        <Ionicons name="trophy" size={20} color="#FFFFFF" />
                      </View>
                    )}
                    <Text style={[styles.badgeName, { color: theme.colors.text }]}>
                      {badge.name}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Review Stats */}
          {profile.reviewStats && profile.reviewStats.totalReviews > 0 && (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Reviews</Text>
              <View style={styles.reviewStats}>
                <View style={styles.ratingContainer}>
                  <Ionicons name="star" size={24} color="#FFD700" />
                  <Text style={[styles.rating, { color: theme.colors.text }]}>
                    {profile.reviewStats.averageRating.toFixed(1)}
                  </Text>
                </View>
                <Text style={[styles.reviewCount, { color: theme.colors.textSecondary }]}>
                  Based on {profile.reviewStats.totalReviews} reviews
                </Text>
              </View>
            </View>
          )}
        </ScrollView>

        {/* Action Buttons */}
        <View style={[styles.actionBar, { backgroundColor: theme.colors.background }]}>
          <TouchableOpacity
            style={[styles.actionButton, styles.passButton]}
            onPress={() => handleAction('pass')}
          >
            <Ionicons name="close" size={32} color="#FF6B6B" />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, styles.superlikeButton]}
            onPress={() => handleAction('superlike')}
          >
            <Ionicons name="star" size={28} color="#4ECDC4" />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, styles.likeButton]}
            onPress={() => handleAction('like')}
          >
            <Ionicons name="heart" size={32} color="#28A745" />
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 50,
    paddingBottom: 16,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  closeButton: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  headerRight: {
    width: 44,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 100,
  },
  photoSection: {
    marginBottom: 24,
  },
  mainPhotoContainer: {
    position: 'relative',
    width: screenWidth,
    height: screenWidth * 1.2,
  },
  mainPhoto: {
    width: '100%',
    height: '100%',
  },
  photoLoader: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.1)',
  },
  photoDots: {
    position: 'absolute',
    bottom: 20,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  thumbnailScroll: {
    marginTop: 16,
  },
  thumbnailContainer: {
    paddingHorizontal: 16,
    gap: 8,
  },
  thumbnail: {
    width: 80,
    height: 80,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  activeThumbnail: {
    borderColor: '#FF6B6B',
  },
  thumbnailImage: {
    width: '100%',
    height: '100%',
  },
  noPhotoContainer: {
    width: screenWidth,
    height: screenWidth * 1.2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  infoSection: {
    paddingHorizontal: 24,
    marginBottom: 24,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  name: {
    fontSize: 28,
    fontWeight: '700',
  },
  age: {
    fontSize: 24,
  },
  datingTypeBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 20,
    marginBottom: 12,
  },
  datingTypeText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  distanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  distance: {
    fontSize: 14,
  },
  section: {
    paddingHorizontal: 24,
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
  interestsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  interestBadge: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  interestText: {
    fontSize: 14,
    fontWeight: '500',
  },
  badgesContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },
  badge: {
    alignItems: 'center',
    width: 80,
  },
  badgeIcon: {
    width: 48,
    height: 48,
    marginBottom: 8,
  },
  badgeIconPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  badgeName: {
    fontSize: 12,
    textAlign: 'center',
  },
  reviewStats: {
    alignItems: 'flex-start',
  },
  ratingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  rating: {
    fontSize: 24,
    fontWeight: '700',
  },
  reviewCount: {
    fontSize: 14,
  },
  actionBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 20,
    paddingBottom: 40,
    gap: 24,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  actionButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  passButton: {
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#FF6B6B',
  },
  superlikeButton: {
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#4ECDC4',
  },
  likeButton: {
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#28A745',
  },
});
