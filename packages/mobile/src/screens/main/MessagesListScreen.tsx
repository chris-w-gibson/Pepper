import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/contexts/ThemeContext';
import { Avatar } from '@/components/common/Avatar';
import { apiClient } from '@/services/api';
import { DATING_TYPE_COLORS, DATING_TYPE_LABELS } from '@/constants';
import { formatDistanceToNow } from 'date-fns';
import type { Match, DatingType } from '@/types';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { MainStackParamList } from '@/navigation/types';

type NavigationProp = NativeStackNavigationProp<MainStackParamList>;

interface ConversationListItem extends Match {
  lastMessage?: {
    content: string;
    senderId: string;
    createdAt: string;
  };
}

export function MessagesListScreen() {
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();
  const [refreshing, setRefreshing] = useState(false);

  // Fetch conversations (matches with messages)
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['conversations'],
    queryFn: async () => {
      const response = await apiClient.getMatches();
      // Filter only matches with conversations
      const matchesWithMessages = response.data.matches.filter(
        (match: Match) => match.lastMessageAt,
      );
      return matchesWithMessages as ConversationListItem[];
    },
  });

  const conversations = data || [];

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }, [refetch]);

  const getDatingTypeColor = (type?: DatingType) => {
    return type ? DATING_TYPE_COLORS[type] : theme.colors.textSecondary;
  };

  const formatLastMessageTime = (timestamp: string) => {
    return formatDistanceToNow(new Date(timestamp), { addSuffix: false });
  };

  const renderConversation = ({ item }: { item: ConversationListItem }) => {
    const isOnline = new Date().getTime() - new Date(item.user.lastActiveAt).getTime() < 300000; // 5 minutes
    const primaryPhoto = item.profile.photoUrls?.[0];

    return (
      <TouchableOpacity
        style={styles.conversationItem}
        onPress={() =>
          navigation.navigate('Chat', {
            matchId: item.id,
            matchName: item.user.username,
          })
        }
        activeOpacity={0.7}
      >
        <View style={styles.avatarContainer}>
          <Avatar
            uri={primaryPhoto}
            name={item.user.username}
            size="large"
            showBorder={isOnline}
            borderColor="#28A745"
          />
          {isOnline && (
            <View style={[styles.onlineIndicator, { borderColor: theme.colors.background }]} />
          )}
        </View>

        <View style={styles.conversationContent}>
          <View style={styles.headerRow}>
            <View style={styles.nameContainer}>
              <Text style={[styles.name, { color: theme.colors.text }]} numberOfLines={1}>
                {item.user.username}
              </Text>
              {item.user.isVerified && (
                <Ionicons name="checkmark-circle" size={16} color="#4ECDC4" />
              )}
              {item.user.datingType && (
                <View
                  style={[
                    styles.datingTypeBadge,
                    { backgroundColor: getDatingTypeColor(item.user.datingType) },
                  ]}
                >
                  <Text style={styles.datingTypeText}>
                    {DATING_TYPE_LABELS[item.user.datingType].slice(0, 1)}
                  </Text>
                </View>
              )}
            </View>
            <Text style={[styles.time, { color: theme.colors.textSecondary }]}>
              {item.lastMessageAt ? formatLastMessageTime(item.lastMessageAt) : ''}
            </Text>
          </View>

          <View style={styles.messageRow}>
            <Text
              style={[
                styles.lastMessage,
                { color: theme.colors.textSecondary },
                item.unreadCount > 0 && styles.unreadMessage,
              ]}
              numberOfLines={2}
            >
              {item.lastMessage?.content || 'Send a message to start chatting!'}
            </Text>
            {item.unreadCount > 0 && (
              <View style={[styles.unreadBadge, { backgroundColor: theme.colors.primary }]}>
                <Text style={styles.unreadCount}>
                  {item.unreadCount > 99 ? '99+' : item.unreadCount}
                </Text>
              </View>
            )}
          </View>

          {item.streakCount > 0 && (
            <View style={styles.streakContainer}>
              <Ionicons name="flame" size={14} color="#FFE66D" />
              <Text style={[styles.streakText, { color: theme.colors.textSecondary }]}>
                {item.streakCount} day streak
              </Text>
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  const renderSeparator = () => (
    <View style={[styles.separator, { backgroundColor: theme.colors.border }]} />
  );

  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      <Ionicons name="chatbubbles-outline" size={80} color={theme.colors.textSecondary} />
      <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>No messages yet</Text>
      <Text style={[styles.emptySubtext, { color: theme.colors.textSecondary }]}>
        When you match with someone, your messages will appear here
      </Text>
      <TouchableOpacity
        style={[styles.discoverButton, { backgroundColor: theme.colors.primary }]}
        onPress={() => navigation.navigate('MainTabs', { screen: 'Discovery' } as any)}
      >
        <Text style={styles.discoverButtonText}>Find Matches</Text>
      </TouchableOpacity>
    </View>
  );

  if (isLoading && !refreshing) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: theme.colors.background }]}>
        <Text style={[styles.errorText, { color: theme.colors.text }]}>
          Failed to load messages
        </Text>
        <TouchableOpacity style={styles.retryButton} onPress={() => refetch()}>
          <Text style={[styles.retryText, { color: theme.colors.primary }]}>Try Again</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <FlatList
        data={conversations}
        renderItem={renderConversation}
        keyExtractor={(item) => item.id}
        ItemSeparatorComponent={renderSeparator}
        contentContainerStyle={[
          styles.listContent,
          conversations.length === 0 && styles.emptyListContent,
        ]}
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
  listContent: {
    flexGrow: 1,
  },
  emptyListContent: {
    justifyContent: 'center',
  },
  conversationItem: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  avatarContainer: {
    position: 'relative',
    marginRight: 12,
  },
  onlineIndicator: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#28A745',
    borderWidth: 2,
  },
  conversationContent: {
    flex: 1,
    justifyContent: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  nameContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  name: {
    fontSize: 16,
    fontWeight: '600',
    marginRight: 6,
  },
  datingTypeBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 6,
  },
  datingTypeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  time: {
    fontSize: 14,
  },
  messageRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  lastMessage: {
    fontSize: 15,
    flex: 1,
    marginRight: 8,
  },
  unreadMessage: {
    fontWeight: '600',
  },
  unreadBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  unreadCount: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  streakContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  streakText: {
    fontSize: 12,
    marginLeft: 4,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 88,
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
