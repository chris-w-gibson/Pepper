import React from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  Dimensions,
  TouchableOpacity,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/contexts/ThemeContext';
import { Badge } from '@/components/common/Badge';
import { DATING_TYPE_COLORS, DATING_TYPE_LABELS } from '@/constants';
import type { DiscoveryProfile, DatingType } from '@/types';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');
const CARD_WIDTH = screenWidth - 32;
const CARD_HEIGHT = screenHeight * 0.65;

interface UserCardProps {
  profile: DiscoveryProfile;
  onPress?: () => void;
  onLike?: () => void;
  onPass?: () => void;
  onSuperLike?: () => void;
}

export function UserCard({
  profile,
  onPress,
  onLike,
  onPass,
  onSuperLike,
}: UserCardProps) {
  const { theme } = useTheme();
  const { user, distance, badges, reviewStats } = profile;
  const primaryPhoto = profile.profile.photoUrls?.[0];
  const age = calculateAge(user.dateOfBirth);

  const getDatingTypeColor = (type?: DatingType) => {
    return type ? DATING_TYPE_COLORS[type] : theme.colors.textSecondary;
  };

  // Create accessibility label
  const accessibilityLabel = `${user.username}, ${age} years old${distance ? `, ${Math.round(distance)} kilometers away` : ''}${user.datingType ? `, looking for ${DATING_TYPE_LABELS[user.datingType]}` : ''}`;

  return (
    <TouchableOpacity
      style={styles.container}
      activeOpacity={0.9}
      onPress={onPress}
      accessible={true}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint="Double tap to view full profile"
    >
      <View style={[styles.card, { backgroundColor: theme.colors.surface }]}>
        {primaryPhoto ? (
          <Image source={{ uri: primaryPhoto }} style={styles.image} />
        ) : (
          <View style={[styles.imagePlaceholder, { backgroundColor: theme.colors.border }]}>
            <Ionicons name="person" size={80} color={theme.colors.textSecondary} />
          </View>
        )}

        <LinearGradient
          colors={['transparent', 'rgba(0,0,0,0.8)']}
          style={styles.gradient}
        >
          <View style={styles.infoContainer}>
            <View style={styles.headerRow}>
              <Text style={styles.name}>{user.username}, {calculateAge(user.dateOfBirth)}</Text>
              {user.isVerified && (
                <Ionicons name="checkmark-circle" size={24} color="#4ECDC4" />
              )}
            </View>

            {user.datingType && (
              <View style={styles.datingTypeRow}>
                <View
                  style={[
                    styles.datingTypeBadge,
                    { backgroundColor: getDatingTypeColor(user.datingType) },
                  ]}
                >
                  <Text style={styles.datingTypeText}>
                    {DATING_TYPE_LABELS[user.datingType]}
                  </Text>
                </View>
              </View>
            )}

            <Text style={styles.bio} numberOfLines={2}>
              {profile.profile.bio || 'No bio yet...'}
            </Text>

            <View style={styles.statsRow}>
              {distance && (
                <View style={styles.stat}>
                  <Ionicons name="location" size={16} color="#FFFFFF" />
                  <Text style={styles.statText}>{Math.round(distance)}km away</Text>
                </View>
              )}
              
              {reviewStats.totalReviews > 0 && (
                <View style={styles.stat}>
                  <Ionicons name="star" size={16} color="#FFE66D" />
                  <Text style={styles.statText}>
                    {reviewStats.averageRating.toFixed(1)} ({reviewStats.totalReviews})
                  </Text>
                </View>
              )}
            </View>

            {badges.length > 0 && (
              <View style={styles.badgesRow}>
                {badges.slice(0, 3).map((badge) => (
                  <Badge
                    key={badge.id}
                    label={badge.name}
                    variant="secondary"
                    size="small"
                    style={styles.badge}
                  />
                ))}
                {badges.length > 3 && (
                  <Text style={styles.moreBadges}>+{badges.length - 3}</Text>
                )}
              </View>
            )}
          </View>
        </LinearGradient>

        <View style={styles.actionButtons}>
          <TouchableOpacity
            style={[styles.actionButton, styles.passButton]}
            onPress={onPass}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel="Pass"
            accessibilityHint="Double tap to pass on this profile"
          >
            <Ionicons name="close" size={30} color="#FF6B6B" />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, styles.superLikeButton]}
            onPress={onSuperLike}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel="Super like"
            accessibilityHint="Double tap to send a super like"
          >
            <Ionicons name="star" size={25} color="#4ECDC4" />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, styles.likeButton]}
            onPress={onLike}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel="Like"
            accessibilityHint="Double tap to like this profile"
          >
            <Ionicons name="heart" size={30} color="#28A745" />
          </TouchableOpacity>
        </View>
      </View>
    </TouchableOpacity>
  );
}

function calculateAge(dateOfBirth: string): number {
  const today = new Date();
  const birthDate = new Date(dateOfBirth);
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  
  return age;
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
  },
  card: {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    borderRadius: 16,
    overflow: 'hidden',
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  image: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  imagePlaceholder: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  gradient: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '50%',
    justifyContent: 'flex-end',
  },
  infoContainer: {
    padding: 20,
    paddingBottom: 80,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  name: {
    fontSize: 28,
    fontWeight: '700',
    color: '#FFFFFF',
    marginRight: 8,
  },
  datingTypeRow: {
    marginBottom: 8,
  },
  datingTypeBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    alignSelf: 'flex-start',
  },
  datingTypeText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  bio: {
    fontSize: 16,
    color: '#FFFFFF',
    marginBottom: 12,
    lineHeight: 22,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  stat: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 16,
  },
  statText: {
    color: '#FFFFFF',
    fontSize: 14,
    marginLeft: 4,
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  badge: {
    marginRight: 8,
  },
  moreBadges: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '500',
  },
  actionButtons: {
    position: 'absolute',
    bottom: 20,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    paddingHorizontal: 40,
  },
  actionButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 15,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3.84,
  },
  passButton: {
    backgroundColor: '#FFE5E5',
  },
  superLikeButton: {
    backgroundColor: '#E5F9F6',
  },
  likeButton: {
    backgroundColor: '#E5F5E5',
  },
});