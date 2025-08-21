import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  RefreshControl,
  Dimensions,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@/contexts/ThemeContext';
import { apiClient } from '@/services/api';
import { haptic } from '@/services/haptics';
import { MatchesSkeleton } from '@/components/matches/MatchesSkeleton';
import { DATING_TYPE_COLORS, DATING_TYPE_LABELS } from '@/constants';
import type { Match, DatingType } from '@/types';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { MainStackParamList } from '@/navigation/types';

const { width: screenWidth } = Dimensions.get('window');
const GRID_COLUMNS = 2;
const CARD_SPACING = 16;
const CARD_WIDTH = (screenWidth - CARD_SPACING * 3) / GRID_COLUMNS;
const CARD_HEIGHT = CARD_WIDTH * 1.3;

type NavigationProp = NativeStackNavigationProp<MainStackParamList>;

export function MatchesScreen() {
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();
  const [refreshing, setRefreshing] = useState(false);

  // Fetch matches
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['matches'],
    queryFn: async () => {
      const response = await apiClient.getMatches();
      return response.data.matches as Match[];
    },
  });

  const matches = data || [];

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }, [refetch]);

  const getDatingTypeColor = (type?: DatingType) => {
    return type ? DATING_TYPE_COLORS[type] : theme.colors.textSecondary;
  };

  const formatLastActiveTime = (lastActiveAt: string) => {
    const now = new Date();
    const lastActive = new Date(lastActiveAt);
    const diffMs = now.getTime() - lastActive.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Active now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    return `${diffDays}d ago`;
  };

  const renderMatch = ({ item }: { item: Match }) => {
    const isOnline = new Date().getTime() - new Date(item.user.lastActiveAt).getTime() < 300000; // 5 minutes
    const primaryPhoto = item.profile.photoUrls?.[0];

    return (
      <TouchableOpacity
        style={styles.card}
        onPress={() => {
          haptic.light();
          navigation.navigate('Chat', { matchId: item.id, matchName: item.user.username });
        }}
        activeOpacity={0.9}
      >
        <View style={[styles.cardContent, { backgroundColor: theme.colors.surface }]}>
          {primaryPhoto ? (
            <Image source={{ uri: primaryPhoto }} style={styles.cardImage} />
          ) : (
            <View style={[styles.imagePlaceholder, { backgroundColor: theme.colors.border }]}>
              <Ionicons name="person" size={60} color={theme.colors.textSecondary} />
            </View>
          )}

          <LinearGradient colors={['transparent', 'rgba(0,0,0,0.7)']} style={styles.gradient}>
            <View style={styles.cardInfo}>
              <View style={styles.headerRow}>
                <Text style={styles.name} numberOfLines={1}>
                  {item.user.username}
                </Text>
                {item.user.isVerified && (
                  <Ionicons name="checkmark-circle" size={16} color="#4ECDC4" />
                )}
              </View>

              {item.user.datingType && (
                <View
                  style={[
                    styles.datingTypeBadge,
                    { backgroundColor: getDatingTypeColor(item.user.datingType) },
                  ]}
                >
                  <Text style={styles.datingTypeText}>
                    {DATING_TYPE_LABELS[item.user.datingType]}
                  </Text>
                </View>
              )}

              <Text style={styles.lastActive}>{formatLastActiveTime(item.user.lastActiveAt)}</Text>
            </View>
          </LinearGradient>

          {isOnline && (
            <View style={[styles.onlineIndicator, { borderColor: theme.colors.surface }]} />
          )}

          {item.unreadCount > 0 && (
            <View style={[styles.unreadBadge, { backgroundColor: theme.colors.primary }]}>
              <Text style={styles.unreadCount}>{item.unreadCount}</Text>
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  const renderHeader = () => (
    <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
      <Text style={[styles.headerTitle, { color: theme.colors.text }]}>Your Matches</Text>
      <TouchableOpacity
        style={styles.filterButton}
        onPress={() => {
          haptic.light();
          // TODO: Implement filter modal
          console.log('Filter matches');
        }}
      >
        <Ionicons name="filter" size={24} color={theme.colors.text} />
      </TouchableOpacity>
    </View>
  );

  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      <Ionicons name="heart-dislike" size={80} color={theme.colors.textSecondary} />
      <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>No matches yet</Text>
      <Text style={[styles.emptySubtext, { color: theme.colors.textSecondary }]}>
        Start swiping to find your perfect match!
      </Text>
      <TouchableOpacity
        style={[styles.discoverButton, { backgroundColor: theme.colors.primary }]}
        onPress={() => navigation.navigate('Discovery')}
      >
        <Text style={styles.discoverButtonText}>Discover People</Text>
      </TouchableOpacity>
    </View>
  );

  if (isLoading && !refreshing) {
    return <MatchesSkeleton />;
  }

  if (error) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: theme.colors.background }]}>
        <Text style={[styles.errorText, { color: theme.colors.text }]}>Failed to load matches</Text>
        <TouchableOpacity style={styles.retryButton} onPress={() => refetch()}>
          <Text style={[styles.retryText, { color: theme.colors.primary }]}>Try Again</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      {renderHeader()}
      <FlatList
        data={matches}
        renderItem={renderMatch}
        keyExtractor={(item) => item.id}
        numColumns={GRID_COLUMNS}
        contentContainerStyle={[
          styles.listContent,
          matches.length === 0 && styles.emptyListContent,
        ]}
        columnWrapperStyle={matches.length > 0 ? styles.row : undefined}
        ListEmptyComponent={renderEmpty}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.colors.primary}
          />
        }
      />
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
    padding: 24,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '700',
  },
  filterButton: {
    padding: 8,
  },
  listContent: {
    padding: CARD_SPACING / 2,
  },
  emptyListContent: {
    flex: 1,
    justifyContent: 'center',
  },
  row: {
    justifyContent: 'space-between',
  },
  card: {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    padding: CARD_SPACING / 2,
  },
  cardContent: {
    flex: 1,
    borderRadius: 16,
    overflow: 'hidden',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
  },
  cardImage: {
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
    paddingVertical: 16,
    paddingHorizontal: 12,
  },
  cardInfo: {
    justifyContent: 'flex-end',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  name: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
    marginRight: 4,
    flex: 1,
  },
  datingTypeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    alignSelf: 'flex-start',
    marginBottom: 4,
  },
  datingTypeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '600',
  },
  lastActive: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.8)',
  },
  onlineIndicator: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#28A745',
    borderWidth: 2,
  },
  unreadBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  unreadCount: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  emptyContainer: {
    alignItems: 'center',
    padding: 40,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '600',
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 24,
  },
  discoverButton: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 24,
  },
  discoverButtonText: {
    color: '#FFFFFF',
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
});
