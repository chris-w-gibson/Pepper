import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  StyleSheet,
  FlatList,
  RefreshControl,
  ActivityIndicator,
  Text,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../contexts/ThemeContext';
import { useDatingPool } from '../../hooks/useDatingPool';
import { GlobalHeader } from '../../components/navigation/GlobalHeader';
import { PoolPost } from '../../components/pool/PoolPost';
import { EmptyState } from '../../components/common/EmptyState';
import { FloatingPepperBalance } from '../../components/pepper/FloatingPepperBalance';
import type { DatingPoolPost } from '@pepper/shared/types/pool';

export function DatingPoolScreen() {
  const { theme } = useTheme();
  const [posts, setPosts] = useState<DatingPoolPost[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  
  const scrollY = useRef(new Animated.Value(0)).current;
  const { fetchPoolFeed, likePost, commentOnPost } = useDatingPool();

  useEffect(() => {
    loadInitialData();
  }, []);

  const loadInitialData = async () => {
    try {
      setIsLoading(true);
      const data = await fetchPoolFeed();
      setPosts(data.posts);
      setHasMore(data.hasMore);
    } catch (error) {
      console.error('Failed to load pool feed:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadInitialData();
    setIsRefreshing(false);
  };

  const handleLoadMore = async () => {
    if (!hasMore || isLoadingMore) return;

    setIsLoadingMore(true);
    try {
      const lastPost = posts[posts.length - 1];
      const data = await fetchPoolFeed(lastPost?.id);
      setPosts(prev => [...prev, ...data.posts]);
      setHasMore(data.hasMore);
    } catch (error) {
      console.error('Failed to load more posts:', error);
    } finally {
      setIsLoadingMore(false);
    }
  };

  const handleLike = async (postId: string) => {
    try {
      await likePost(postId);
      setPosts(prev => prev.map(post => 
        post.id === postId 
          ? { 
              ...post, 
              isLiked: !post.isLiked,
              likeCount: post.isLiked ? post.likeCount - 1 : post.likeCount + 1
            }
          : post
      ));
    } catch (error) {
      console.error('Failed to like post:', error);
    }
  };

  const handleComment = async (postId: string, comment: string) => {
    try {
      const newComment = await commentOnPost(postId, comment);
      setPosts(prev => prev.map(post =>
        post.id === postId
          ? {
              ...post,
              commentCount: post.commentCount + 1,
              recentComments: [...(post.recentComments || []), newComment].slice(-3)
            }
          : post
      ));
    } catch (error) {
      console.error('Failed to comment:', error);
    }
  };

  const renderPost = ({ item, index }: { item: DatingPoolPost; index: number }) => {
    const inputRange = [
      (index - 1) * 400,
      index * 400,
      (index + 1) * 400,
    ];

    const scale = scrollY.interpolate({
      inputRange,
      outputRange: [0.95, 1, 0.95],
      extrapolate: 'clamp',
    });

    const opacity = scrollY.interpolate({
      inputRange,
      outputRange: [0.7, 1, 0.7],
      extrapolate: 'clamp',
    });

    return (
      <Animated.View style={{ transform: [{ scale }], opacity }}>
        <PoolPost
          post={item}
          onLike={() => handleLike(item.id)}
          onComment={(comment) => handleComment(item.id, comment)}
          onUserPress={(userId) => {/* Navigate to user profile */}}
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
        icon="🏊"
        title="Your dating pool is empty"
        description="Follow more people in Discovery to see their posts here"
        action={{
          label: "Explore Discovery",
          onPress: () => {/* Navigate to Discovery */}
        }}
      />
    );
  };

  const renderHeader = () => {
    return (
      <View style={[styles.header, { backgroundColor: theme.colors.surface }]}>
        <Text style={[styles.headerTitle, { color: theme.colors.text }]}>
          Your Dating Pool
        </Text>
        <Text style={[styles.headerSubtitle, { color: theme.colors.textSecondary }]}>
          Posts from people you follow
        </Text>
      </View>
    );
  };

  if (isLoading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]}>
        <GlobalHeader title="Dating Pool" />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]} edges={['left', 'right', 'bottom']}>
      <GlobalHeader 
        title="Dating Pool"
        rightAction={{
          icon: 'create-outline',
          onPress: () => {/* Navigate to create post */}
        }}
      />
      
      <FlatList
        data={posts}
        keyExtractor={(item) => item.id}
        renderItem={renderPost}
        ListHeaderComponent={renderHeader}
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
        contentContainerStyle={posts.length === 0 ? styles.emptyContainer : styles.list}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: true }
        )}
        scrollEventThrottle={16}
      />

      <FloatingPepperBalance position="bottom-right" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    padding: 16,
    marginBottom: 8,
    borderRadius: 12,
    marginHorizontal: 16,
    marginTop: 8,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 14,
  },
  list: {
    paddingBottom: 20,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  footer: {
    paddingVertical: 20,
    alignItems: 'center',
  },
});