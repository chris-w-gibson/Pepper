import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  View,
  StyleSheet,
  Animated,
  PanResponder,
  Dimensions,
  ActivityIndicator,
  Text,
  TouchableOpacity,
} from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/contexts/ThemeContext';
import { UserCard } from '@/components/cards/UserCard';
import { FilterPills } from '@/components/discovery/FilterPills';
import { DiscoverySkeleton } from '@/components/discovery/DiscoverySkeleton';
import { ProfilePreview } from '@/components/discovery/ProfilePreview';
import { apiClient } from '@/services/api';
import { haptic } from '@/services/haptics';
import type { DiscoveryProfile } from '@/types';
import type { FilterOption } from '@/components/discovery/FilterPills';

const { width: screenWidth } = Dimensions.get('window');
const SWIPE_THRESHOLD = 0.25 * screenWidth;
const SWIPE_OUT_DURATION = 250;
const MAX_UNDO_HISTORY = 5;

interface SwipeAction {
  profile: DiscoveryProfile;
  action: 'like' | 'pass';
  timestamp: number;
}

export function DiscoveryScreen() {
  const { theme } = useTheme();
  const queryClient = useQueryClient();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [swipeHistory, setSwipeHistory] = useState<SwipeAction[]>([]);
  const [isUndoing, setIsUndoing] = useState(false);
  const [profilePreviewVisible, setProfilePreviewVisible] = useState(false);
  const [selectedProfile, setSelectedProfile] = useState<DiscoveryProfile | null>(null);
  const [filters, setFilters] = useState<FilterOption[]>([
    { id: 'age_18_25', label: '18-25', icon: 'calendar-outline', active: false },
    { id: 'age_26_35', label: '26-35', icon: 'calendar-outline', active: false },
    { id: 'distance_5km', label: '< 5km', icon: 'location-outline', active: false },
    { id: 'distance_10km', label: '< 10km', icon: 'location-outline', active: false },
    { id: 'verified', label: 'Verified', icon: 'checkmark-circle-outline', active: false },
    { id: 'active_today', label: 'Active Today', icon: 'time-outline', active: false },
  ]);

  // Build filter params from active filters
  const getFilterParams = () => {
    const params: any = {};
    const activeFilters = filters.filter((f) => f.active);

    activeFilters.forEach((filter) => {
      switch (filter.id) {
        case 'age_18_25':
          params.minAge = 18;
          params.maxAge = 25;
          break;
        case 'age_26_35':
          params.minAge = 26;
          params.maxAge = 35;
          break;
        case 'distance_5km':
          params.maxDistance = 5;
          break;
        case 'distance_10km':
          params.maxDistance = 10;
          break;
        case 'verified':
          params.verifiedOnly = true;
          break;
        case 'active_today':
          params.activeToday = true;
          break;
      }
    });

    return params;
  };

  // Fetch discovery profiles
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['discovery', filters],
    queryFn: async () => {
      const params = getFilterParams();
      const response = await apiClient.getDiscoveryFeed(params);
      return response.data.profiles as DiscoveryProfile[];
    },
  });

  // Follow mutation
  const followMutation = useMutation({
    mutationFn: (userId: string) => apiClient.followUser(userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['matches'] });
    },
  });

  // Unfollow mutation for undo
  const unfollowMutation = useMutation({
    mutationFn: (userId: string) => apiClient.unfollowUser(userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['matches'] });
    },
  });

  const profiles = data || [];
  const currentProfile = profiles[currentIndex];

  // Animation values
  const position = useRef(new Animated.ValueXY()).current;
  const rotation = position.x.interpolate({
    inputRange: [-screenWidth / 2, 0, screenWidth / 2],
    outputRange: ['-10deg', '0deg', '10deg'],
    extrapolate: 'clamp',
  });

  // Like/Nope opacity
  const likeOpacity = position.x.interpolate({
    inputRange: [0, screenWidth / 4],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  const nopeOpacity = position.x.interpolate({
    inputRange: [-screenWidth / 4, 0],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

  // Next card animations
  const nextCardOpacity = position.x.interpolate({
    inputRange: [-screenWidth / 2, 0, screenWidth / 2],
    outputRange: [1, 0.8, 1],
    extrapolate: 'clamp',
  });

  const nextCardScale = position.x.interpolate({
    inputRange: [-screenWidth / 2, 0, screenWidth / 2],
    outputRange: [1, 0.9, 1],
    extrapolate: 'clamp',
  });

  // Reset position
  const resetPosition = useCallback(() => {
    Animated.spring(position, {
      toValue: { x: 0, y: 0 },
      useNativeDriver: false,
      tension: 40,
      friction: 8,
    }).start();
  }, [position]);

  // Complete swipe
  const completeSwipe = useCallback(
    (direction: 'left' | 'right') => {
      const x = direction === 'right' ? screenWidth + 100 : -screenWidth - 100;

      Animated.timing(position, {
        toValue: { x, y: 0 },
        duration: SWIPE_OUT_DURATION,
        useNativeDriver: false,
      }).start(() => {
        position.setValue({ x: 0, y: 0 });

        if (!isUndoing) {
          // Add to history
          const action: SwipeAction = {
            profile: currentProfile,
            action: direction === 'right' ? 'like' : 'pass',
            timestamp: Date.now(),
          };

          setSwipeHistory((prev) => {
            const newHistory = [...prev, action];
            // Keep only the last MAX_UNDO_HISTORY actions
            return newHistory.slice(-MAX_UNDO_HISTORY);
          });
        }

        setCurrentIndex((prev) => prev + 1);
        setIsUndoing(false);
      });
    },
    [position, currentProfile, isUndoing],
  );

  // Handle swipe
  const handleSwipe = useCallback(
    async (direction: 'left' | 'right') => {
      if (!currentProfile) return;

      if (direction === 'right') {
        haptic.medium();
        followMutation.mutate(currentProfile.user.id);
      } else {
        haptic.light();
      }

      completeSwipe(direction);
    },
    [currentProfile, followMutation, completeSwipe],
  );

  // Undo last swipe
  const handleUndo = useCallback(async () => {
    if (swipeHistory.length === 0 || currentIndex === 0) return;

    haptic.success();
    setIsUndoing(true);

    const lastAction = swipeHistory[swipeHistory.length - 1];

    // Revert the action
    if (lastAction.action === 'like') {
      await unfollowMutation.mutateAsync(lastAction.profile.user.id);
    }

    // Remove from history
    setSwipeHistory((prev) => prev.slice(0, -1));

    // Go back to previous profile
    setCurrentIndex((prev) => prev - 1);

    // Animate card back
    Animated.spring(position, {
      toValue: { x: 0, y: 0 },
      useNativeDriver: false,
      tension: 40,
      friction: 8,
    }).start();
  }, [swipeHistory, currentIndex, unfollowMutation, position]);

  // Pan responder
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        haptic.selection();
      },
      onPanResponderMove: (_, gesture) => {
        position.setValue({ x: gesture.dx, y: gesture.dy });
      },
      onPanResponderRelease: (_, gesture) => {
        if (gesture.dx > SWIPE_THRESHOLD) {
          handleSwipe('right');
        } else if (gesture.dx < -SWIPE_THRESHOLD) {
          handleSwipe('left');
        } else {
          resetPosition();
        }
      },
    }),
  ).current;

  // Action handlers
  const handleLike = () => handleSwipe('right');
  const handlePass = () => handleSwipe('left');
  const handleSuperLike = () => {
    haptic.success();
    // TODO: Implement super like
    console.log('Super like!');
  };

  const handleToggleFilter = (filterId: string) => {
    setFilters((prev) =>
      prev.map((filter) =>
        filter.id === filterId ? { ...filter, active: !filter.active } : filter,
      ),
    );
    // Reset to beginning when filters change
    setCurrentIndex(0);
  };

  const handleOpenAdvancedFilters = () => {
    // TODO: Open advanced filters modal
    console.log('Open advanced filters');
  };

  const handleOpenProfilePreview = (profile: DiscoveryProfile) => {
    haptic.medium();
    setSelectedProfile(profile);
    setProfilePreviewVisible(true);
  };

  const handleCloseProfilePreview = () => {
    setProfilePreviewVisible(false);
    setSelectedProfile(null);
  };

  const handlePreviewLike = () => {
    if (selectedProfile) {
      followMutation.mutate(selectedProfile.user.id);
      completeSwipe('right');
    }
  };

  const handlePreviewPass = () => {
    completeSwipe('left');
  };

  const handlePreviewSuperLike = () => {
    // TODO: Implement super like
    haptic.success();
    console.log('Super like from preview!');
    completeSwipe('right');
  };

  // Fetch more profiles when running low
  useEffect(() => {
    if (profiles.length > 0 && currentIndex >= profiles.length - 3) {
      refetch();
    }
  }, [currentIndex, profiles.length, refetch]);

  if (isLoading && profiles.length === 0) {
    return <DiscoverySkeleton />;
  }

  if (error) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: theme.colors.background }]}>
        <Text style={[styles.errorText, { color: theme.colors.text }]}>
          Failed to load profiles
        </Text>
        <TouchableOpacity style={styles.retryButton} onPress={() => refetch()}>
          <Text style={[styles.retryText, { color: theme.colors.primary }]}>Try Again</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (currentIndex >= profiles.length) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: theme.colors.background }]}>
        <Ionicons name="heart-dislike" size={80} color={theme.colors.textSecondary} />
        <Text style={[styles.noMoreText, { color: theme.colors.text }]}>No more profiles</Text>
        <Text style={[styles.noMoreSubtext, { color: theme.colors.textSecondary }]}>
          Check back later for more matches
        </Text>
        <TouchableOpacity
          style={[styles.refreshButton, { backgroundColor: theme.colors.primary }]}
          onPress={() => {
            setCurrentIndex(0);
            refetch();
          }}
        >
          <Text style={styles.refreshButtonText}>Refresh</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      {/* Filter Pills */}
      <FilterPills
        filters={filters}
        onToggleFilter={handleToggleFilter}
        onOpenAdvanced={handleOpenAdvancedFilters}
      />

      {/* Undo button */}
      {swipeHistory.length > 0 && currentIndex > 0 && (
        <Animated.View
          style={[
            styles.undoButton,
            {
              opacity: position.x.interpolate({
                inputRange: [-50, 0, 50],
                outputRange: [0.3, 1, 0.3],
                extrapolate: 'clamp',
              }),
            },
          ]}
        >
          <TouchableOpacity
            onPress={handleUndo}
            style={[styles.undoButtonInner, { backgroundColor: theme.colors.surface }]}
            disabled={isUndoing}
          >
            <Ionicons name="arrow-undo" size={24} color={theme.colors.primary} />
            <Text style={[styles.undoText, { color: theme.colors.text }]}>Undo</Text>
          </TouchableOpacity>
        </Animated.View>
      )}

      {/* Next card preview */}
      {profiles[currentIndex + 1] && (
        <Animated.View
          style={[
            styles.cardContainer,
            {
              opacity: nextCardOpacity,
              transform: [{ scale: nextCardScale }],
            },
          ]}
        >
          <UserCard profile={profiles[currentIndex + 1]} />
        </Animated.View>
      )}

      {/* Current card */}
      {currentProfile && (
        <Animated.View
          style={[
            styles.cardContainer,
            {
              transform: [
                { translateX: position.x },
                { translateY: position.y },
                { rotate: rotation },
              ],
            },
          ]}
          {...panResponder.panHandlers}
        >
          <UserCard
            profile={currentProfile}
            onPress={() => handleOpenProfilePreview(currentProfile)}
            onLike={handleLike}
            onPass={handlePass}
            onSuperLike={handleSuperLike}
          />

          {/* Like indicator */}
          <Animated.View style={[styles.likeIndicator, { opacity: likeOpacity }]}>
            <Text style={styles.likeText}>LIKE</Text>
          </Animated.View>

          {/* Nope indicator */}
          <Animated.View style={[styles.nopeIndicator, { opacity: nopeOpacity }]}>
            <Text style={styles.nopeText}>NOPE</Text>
          </Animated.View>
        </Animated.View>
      )}

      {/* Profile Preview Modal */}
      <ProfilePreview
        visible={profilePreviewVisible}
        profile={selectedProfile}
        onClose={handleCloseProfilePreview}
        onLike={handlePreviewLike}
        onPass={handlePreviewPass}
        onSuperLike={handlePreviewSuperLike}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    paddingTop: 20,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  cardContainer: {
    position: 'absolute',
    top: 100, // Adjusted to account for filter pills
  },
  likeIndicator: {
    position: 'absolute',
    top: 50,
    left: 20,
    padding: 10,
    borderWidth: 3,
    borderColor: '#28A745',
    borderRadius: 10,
    transform: [{ rotate: '-30deg' }],
  },
  likeText: {
    fontSize: 32,
    fontWeight: '800',
    color: '#28A745',
  },
  nopeIndicator: {
    position: 'absolute',
    top: 50,
    right: 20,
    padding: 10,
    borderWidth: 3,
    borderColor: '#FF6B6B',
    borderRadius: 10,
    transform: [{ rotate: '30deg' }],
  },
  nopeText: {
    fontSize: 32,
    fontWeight: '800',
    color: '#FF6B6B',
  },
  undoButton: {
    position: 'absolute',
    top: 60, // Adjusted to be below filter pills
    left: 20,
    zIndex: 100,
  },
  undoButtonInner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3.84,
  },
  undoText: {
    marginLeft: 6,
    fontSize: 16,
    fontWeight: '600',
  },
  errorText: {
    fontSize: 18,
    marginBottom: 16,
  },
  retryButton: {
    padding: 12,
  },
  retryText: {
    fontSize: 16,
    fontWeight: '600',
  },
  noMoreText: {
    fontSize: 24,
    fontWeight: '700',
    marginTop: 16,
  },
  noMoreSubtext: {
    fontSize: 16,
    marginTop: 8,
    textAlign: 'center',
  },
  refreshButton: {
    marginTop: 24,
    paddingVertical: 12,
    paddingHorizontal: 32,
    borderRadius: 24,
  },
  refreshButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
