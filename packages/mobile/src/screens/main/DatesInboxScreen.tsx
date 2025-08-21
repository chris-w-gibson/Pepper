import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  StyleSheet,
  FlatList,
  Text,
  TouchableOpacity,
  RefreshControl,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../contexts/ThemeContext';
import { useNavigation } from '@react-navigation/native';
import { useDates } from '../../hooks/useDates';
import { GlobalHeader } from '../../components/navigation/GlobalHeader';
import { DateChatRow } from '../../components/dates/DateChatRow';
import { EmptyState } from '../../components/common/EmptyState';
import { SwipeableRow } from '../../components/common/SwipeableRow';
import type { DateChat } from '@pepper/shared/types/dates';

export function DatesInboxScreen() {
  const { theme } = useTheme();
  const navigation = useNavigation();
  const [chats, setChats] = useState<DateChat[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [archivedCount, setArchivedCount] = useState(0);
  
  const { fetchDatesInbox, archiveChat, unarchiveChat } = useDates();
  const animatedValues = useRef(new Map<string, Animated.Value>()).current;

  useEffect(() => {
    loadChats();
  }, []);

  const loadChats = async () => {
    try {
      setIsLoading(true);
      const data = await fetchDatesInbox();
      
      // Sort by unread first, then by streak count
      const sorted = data.chats.sort((a, b) => {
        if (a.hasUnread && !b.hasUnread) return -1;
        if (!a.hasUnread && b.hasUnread) return 1;
        return (b.streakCount || 0) - (a.streakCount || 0);
      });
      
      setChats(sorted);
      setArchivedCount(data.archivedCount);
    } catch (error) {
      console.error('Failed to load chats:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadChats();
    setIsRefreshing(false);
  };

  const handleChatPress = (chat: DateChat) => {
    navigation.navigate('Chat', { matchId: chat.matchId });
  };

  const handleArchive = async (chat: DateChat) => {
    // Get or create animation value
    if (!animatedValues.has(chat.id)) {
      animatedValues.set(chat.id, new Animated.Value(1));
    }
    const animValue = animatedValues.get(chat.id)!;

    // Animate out
    Animated.timing(animValue, {
      toValue: 0,
      duration: 300,
      useNativeDriver: true,
    }).start(async () => {
      try {
        await archiveChat(chat.id);
        setChats(prev => prev.filter(c => c.id !== chat.id));
        setArchivedCount(prev => prev + 1);
      } catch (error) {
        // Animate back in on error
        Animated.timing(animValue, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }).start();
      }
    });
  };

  const renderChat = ({ item }: { item: DateChat }) => {
    if (!animatedValues.has(item.id)) {
      animatedValues.set(item.id, new Animated.Value(1));
    }
    const animValue = animatedValues.get(item.id)!;

    return (
      <Animated.View
        style={{
          opacity: animValue,
          transform: [
            {
              scale: animValue,
            },
            {
              translateX: animValue.interpolate({
                inputRange: [0, 1],
                outputRange: [300, 0],
              }),
            },
          ],
        }}
      >
        <SwipeableRow
          onSwipeLeft={() => handleArchive(item)}
          leftAction={{
            icon: 'archive',
            color: theme.colors.warning,
            text: 'Archive',
          }}
        >
          <DateChatRow
            chat={item}
            onPress={() => handleChatPress(item)}
          />
        </SwipeableRow>
      </Animated.View>
    );
  };

  const renderHeader = () => {
    if (chats.length === 0) return null;

    return (
      <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
        <Text style={[styles.headerTitle, { color: theme.colors.text }]}>
          Active Dates
        </Text>
        {archivedCount > 0 && (
          <TouchableOpacity
            style={styles.archivedButton}
            onPress={() => navigation.navigate('ArchivedDates')}
          >
            <Text style={[styles.archivedText, { color: theme.colors.primary }]}>
              {archivedCount} Archived
            </Text>
            <Ionicons 
              name="chevron-forward" 
              size={16} 
              color={theme.colors.primary} 
            />
          </TouchableOpacity>
        )}
      </View>
    );
  };

  const renderEmpty = () => {
    return (
      <EmptyState
        icon="💬"
        title="No active dates yet"
        description="When you match with someone, your conversations will appear here"
        action={{
          label: "Explore Discovery",
          onPress: () => navigation.navigate('Discovery'),
        }}
      />
    );
  };

  const renderSeparator = () => {
    return <View style={[styles.separator, { backgroundColor: theme.colors.border }]} />;
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]} edges={['left', 'right', 'bottom']}>
      <GlobalHeader 
        title="Dates"
        rightAction={{
          icon: 'search',
          onPress: () => {/* Search functionality */}
        }}
      />
      <FlatList
        data={chats}
        keyExtractor={(item) => item.id}
        renderItem={renderChat}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        ItemSeparatorComponent={renderSeparator}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            colors={[theme.colors.primary]}
            tintColor={theme.colors.primary}
          />
        }
        contentContainerStyle={chats.length === 0 ? styles.emptyContainer : undefined}
      />
    </SafeAreaView>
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
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '600',
  },
  archivedButton: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  archivedText: {
    fontSize: 14,
    marginRight: 4,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 88, // Align with text after avatar
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
  },
});