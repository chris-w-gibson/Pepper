import React, { memo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Dimensions,
  ImageBackground,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../contexts/ThemeContext';
import { Avatar } from '../common/Avatar';
import { Badge } from '../common/Badge';
import { PersonaBadge } from '../badges/PersonaBadge';
import { PepperBalance } from '../pepper/PepperBalance';
import type { DiscoveryProfile } from '@pepper/shared/types/discovery';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CARD_WIDTH = SCREEN_WIDTH - 32;
const CARD_HEIGHT = CARD_WIDTH * 1.4;

interface Props {
  profile: DiscoveryProfile;
  onEnterPool: () => void;
  onSpiceUp: () => void;
  followAnimation?: Animated.Value;
  showCoaching?: boolean;
}

export const DiscoveryUserCard = memo(({
  profile,
  onEnterPool,
  onSpiceUp,
  followAnimation,
  showCoaching,
}: Props) => {
  const { theme } = useTheme();
  
  const handleStoryPress = useCallback(() => {
    // Open story viewer
  }, []);

  const buttonScale = followAnimation?.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [1, 1.2, 1],
  }) || 1;

  const checkOpacity = followAnimation?.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
  }) || 0;

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.card }]}>
      {/* Main Photo Area */}
      <ImageBackground
        source={{ uri: profile.photoUrls[0] }}
        style={styles.imageBackground}
        imageStyle={styles.image}
      >
        <LinearGradient
          colors={['transparent', 'rgba(0,0,0,0.8)']}
          style={styles.gradient}
        >
          {/* Story Ring on Avatar */}
          <TouchableOpacity
            style={styles.avatarContainer}
            onPress={handleStoryPress}
            activeOpacity={0.8}
          >
            <Avatar
              size={60}
              uri={profile.photoUrls[0]}
              hasStory={profile.hasActiveStory}
              storyViewed={profile.storyViewed}
            />
          </TouchableOpacity>

          {/* User Info */}
          <View style={styles.userInfo}>
            <View style={styles.nameRow}>
              <Text style={[styles.name, { color: theme.colors.white }]}>
                {profile.name}, {profile.age}
              </Text>
              {profile.isVerified && (
                <Ionicons 
                  name="checkmark-circle" 
                  size={20} 
                  color={theme.colors.primary} 
                  style={styles.verifiedIcon}
                />
              )}
            </View>
            
            {/* Persona Badge */}
            <PersonaBadge 
              persona={profile.personaType} 
              size="small"
              style={styles.personaBadge}
            />

            {/* Distance */}
            {profile.distance && (
              <Text style={[styles.distance, { color: theme.colors.white }]}>
                {profile.distance} away
              </Text>
            )}
          </View>

          {/* Badge Showcase (Top 3) */}
          {profile.badges.length > 0 && (
            <View style={styles.badgeRow}>
              {profile.badges.slice(0, 3).map((badge, index) => (
                <View key={badge.id} style={styles.badge}>
                  <Badge
                    tier={badge.tier}
                    colorHex={badge.colorHex}
                    size={24}
                    animated={index === 0}
                  />
                </View>
              ))}
            </View>
          )}
        </LinearGradient>
      </ImageBackground>

      {/* Action Buttons */}
      <View style={styles.actions}>
        {/* Enter Pool Button */}
        <Animated.View style={{ transform: [{ scale: buttonScale }], flex: 1 }}>
          <TouchableOpacity
            style={[
              styles.enterPoolButton,
              { 
                backgroundColor: profile.isFollowing 
                  ? theme.colors.success 
                  : theme.colors.primary 
              }
            ]}
            onPress={onEnterPool}
            disabled={profile.isFollowing}
            activeOpacity={0.8}
          >
            {profile.isFollowing ? (
              <>
                <Animated.View style={{ opacity: checkOpacity }}>
                  <Ionicons name="checkmark" size={20} color={theme.colors.white} />
                </Animated.View>
                <Text style={[styles.buttonText, { color: theme.colors.white }]}>
                  Following
                </Text>
              </>
            ) : (
              <>
                <Ionicons name="add-circle-outline" size={20} color={theme.colors.white} />
                <Text style={[styles.buttonText, { color: theme.colors.white }]}>
                  Enter Pool
                </Text>
              </>
            )}
          </TouchableOpacity>
        </Animated.View>

        {/* Spice Up Button */}
        <TouchableOpacity
          style={[styles.spiceButton, { backgroundColor: theme.colors.card }]}
          onPress={onSpiceUp}
          activeOpacity={0.8}
        >
          <PepperBalance compact />
        </TouchableOpacity>
      </View>

      {/* Coaching indicators */}
      {showCoaching && (
        <>
          <View style={[styles.coachingDot, styles.enterPoolDot]} />
          <View style={[styles.coachingDot, styles.spiceDot]} />
        </>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    marginHorizontal: 16,
    marginVertical: 8,
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
  },
  imageBackground: {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
  },
  image: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  gradient: {
    flex: 1,
    justifyContent: 'flex-end',
    padding: 16,
  },
  avatarContainer: {
    position: 'absolute',
    top: 16,
    left: 16,
  },
  userInfo: {
    marginBottom: 16,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  name: {
    fontSize: 24,
    fontWeight: 'bold',
  },
  verifiedIcon: {
    marginLeft: 6,
  },
  personaBadge: {
    marginVertical: 8,
  },
  distance: {
    fontSize: 14,
    opacity: 0.8,
  },
  badgeRow: {
    position: 'absolute',
    top: 16,
    right: 16,
    flexDirection: 'row',
  },
  badge: {
    marginLeft: 8,
  },
  actions: {
    flexDirection: 'row',
    padding: 16,
    gap: 12,
  },
  enterPoolButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    gap: 8,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  spiceButton: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.1)',
    justifyContent: 'center',
  },
  coachingDot: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FF6B6B',
  },
  enterPoolDot: {
    bottom: 40,
    left: 100,
  },
  spiceDot: {
    bottom: 40,
    right: 40,
  },
});