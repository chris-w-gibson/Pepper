import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  StyleSheet,
  FlatList,
  RefreshControl,
  ActivityIndicator,
  Text,
  TouchableOpacity,
  Animated,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../contexts/ThemeContext';
import { useDiscovery } from '../../hooks/useDiscovery';
import { useToast } from '../../hooks/useToast';
import { GlobalHeader } from '../../components/navigation/GlobalHeader';
import { DiscoveryUserCard } from '../../components/discovery/DiscoveryUserCard';
import { SpiceUpOverlay } from '../../components/discovery/SpiceUpOverlay';
import { DiscoverySkeleton } from '../../components/discovery/DiscoverySkeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { CoachingBubble } from '../../components/onboarding/CoachingBubble';
import type { DiscoveryProfile } from '@pepper/shared/types/discovery';

const SCREEN_HEIGHT = Dimensions.get('window').height;

export function DiscoveryFeedScreen() {
  const { theme } = useTheme();
  const { showToast } = useToast();
  const [profiles, setProfiles] = useState<DiscoveryProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [spiceUpTarget, setSpiceUpTarget] = useState<DiscoveryProfile | null>(null);
  const [showCoaching, setShowCoaching] = useState(false);
  
  const scrollY = useRef(new Animated.Value(0)).current;
  const followAnimations = useRef<Map<string, Animated.Value>>(new Map()).current;
  
  const { fetchDiscoveryFeed, followUser, checkFirstTimeUser } = useDiscovery();

  useEffect(() => {
    loadInitialData();
    checkAndShowCoaching();
  }, []);

  const loadInitialData = async () => {
    try {
      setIsLoading(true);
      const data = await fetchDiscoveryFeed();
      setProfiles(data.profiles);
      setHasMore(data.hasMore);
    } catch (error) {
      showToast('Failed to load discovery feed', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const checkAndShowCoaching = async () => {
    const isFirstTime = await checkFirstTimeUser();
    if (isFirstTime) {
      setShowCoaching(true);
    }
  };

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const data = await fetchDiscoveryFeed();
      setProfiles(data.profiles);
      setHasMore(data.hasMore);
      scrollY.setValue(0);
    } catch (error) {
      showToast('Failed to refresh feed', 'error');
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  const handleLoadMore = useCallback(async () => {
    if (!hasMore || isLoadingMore) return;

    setIsLoadingMore(true);
    try {
      const lastProfile = profiles[profiles.length - 1];
      const data = await fetchDiscoveryFeed({ cursor: lastProfile?.id });
      setProfiles(prev => [...prev, ...data.profiles]);
      setHasMore(data.hasMore);
    } catch (error) {
      showToast('Failed to load more profiles', 'error');
    } finally {
      setIsLoadingMore(false);
    }
  }, [profiles, hasMore, isLoadingMore]);

  const handleEnterPool = useCallback(async (profile: DiscoveryProfile) => {
    // Initialize animation if not exists
    if (!followAnimations.has(profile.id)) {
      followAnimations.set(profile.id, new Animated.Value(0));
    }
    
    const animation = followAnimations.get(profile.id)!;
    
    try {
      // Optimistic update
      const updatedProfiles = profiles.map(p => 
        p.id === profile.id ? { ...p, isFollowing: true } : p
      );
      setProfiles(updatedProfiles);

      // Animate button
      Animated.sequence([
        Animated.timing(animation, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.timing(animation, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();

      await followUser(profile.id);
      showToast(`👋 You've entered ${profile.name}'s Pool!`, 'success');
    } catch (error) {
      // Revert on error
      const revertedProfiles = profiles.map(p => 
        p.id === profile.id ? { ...p, isFollowing: false } : p
      );
      setProfiles(revertedProfiles);
      
      if (error.message?.includes('rate limit')) {
        showToast('Slow down! Too many follows', 'warning');
      } else {
        showToast('Failed to follow user', 'error');
      }
    }
  }, [profiles]);

  const handleSpiceUp = useCallback((profile: DiscoveryProfile) => {
    setSpiceUpTarget(profile);
  }, []);

  const renderProfile = ({ item, index }: { item: DiscoveryProfile; index: number }) => {
    const inputRange = [
      (index - 1) * SCREEN_HEIGHT * 0.8,
      index * SCREEN_HEIGHT * 0.8,
      (index + 1) * SCREEN_HEIGHT * 0.8,
    ];

    const scale = scrollY.interpolate({
      inputRange,
      outputRange: [0.9, 1, 0.9],
      extrapolate: 'clamp',
    });

    const opacity = scrollY.interpolate({
      inputRange,
      outputRange: [0.7, 1, 0.7],
      extrapolate: 'clamp',
    });

    return (
      <Animated.View style={{ transform: [{ scale }], opacity }}>
        <DiscoveryUserCard
          profile={item}
          onEnterPool={() => handleEnterPool(item)}
          onSpiceUp={() => handleSpiceUp(item)}
          followAnimation={followAnimations.get(item.id)}
          showCoaching={showCoaching && index === 0}
        />
      </Animated.View>
    );
  };

  const renderFooter = () => {
    if (!isLoadingMore) return null;
    
    return (
      <View style={styles.footer}>
        <ActivityIndicator size="small" color={theme.colors.primary} />
      </View>
    );
  };

  const renderEmpty = () => {
    if (isLoading) return null;
    
    return (
      <EmptyState
        icon="🔍"
        title="No profiles found"
        description="Try adjusting your discovery filters or check back later"
        action={{
          label: "Adjust Filters",
          onPress: () => {/* Navigate to filters */}
        }}
      />
    );
  };

  if (isLoading) {
    return <DiscoverySkeleton />;
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]} edges={['left', 'right', 'bottom']}>
      <GlobalHeader 
        title="Discovery"
        rightAction={{
          icon: 'filter',
          onPress: () => {/* Navigate to filters */}
        }}
      />
      <FlatList
        data={profiles}
        keyExtractor={(item) => item.id}
        renderItem={renderProfile}
        onEndReached={handleLoadMore}
        onEndReachedThreshold={0.5}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            colors={[theme.colors.primary]}
            tintColor={theme.colors.primary}
          />
        }
        ListFooterComponent={renderFooter}
        ListEmptyComponent={renderEmpty}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.list}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: true }
        )}
        scrollEventThrottle={16}
        removeClippedSubviews={true}
        maxToRenderPerBatch={3}
        windowSize={5}
      />

      {spiceUpTarget && (
        <SpiceUpOverlay
          profile={spiceUpTarget}
          onClose={() => setSpiceUpTarget(null)}
          onSuccess={() => {
            setSpiceUpTarget(null);
            showToast('🌶️ Spice message sent!', 'success');
          }}
        />
      )}

      {showCoaching && (
        <>
          <CoachingBubble
            target="enter-pool"
            text="Tap to add to your Dating Pool"
            position={{ bottom: 120, left: 20 }}
            onDismiss={() => setShowCoaching(false)}
          />
          <CoachingBubble
            target="spice-up"
            text="Send a pepper message"
            position={{ bottom: 120, right: 20 }}
            onDismiss={() => setShowCoaching(false)}
          />
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  list: {
    paddingBottom: 20,
  },
  footer: {
    paddingVertical: 20,
    alignItems: 'center',
  },
});