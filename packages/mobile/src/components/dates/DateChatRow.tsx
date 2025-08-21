import React, { memo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../contexts/ThemeContext';
import { Avatar } from '../common/Avatar';
import { StreakBadge } from '../badges/StreakBadge';
import type { DateChat } from '@pepper/shared/types/dates';

interface Props {
  chat: DateChat;
  onPress: () => void;
}

export const DateChatRow = memo(({ chat, onPress }: Props) => {
  const { theme } = useTheme();
  
  const isStreakCooled = chat.streakCount === 0 && chat.lastStreakCount && chat.lastStreakCount > 0;
  
  return (
    <TouchableOpacity
      style={[styles.container, { backgroundColor: theme.colors.card }]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <View style={styles.avatarContainer}>
        <Avatar
          size={56}
          uri={chat.otherUser.photoUrl}
          hasStory={chat.otherUser.hasActiveStory}
          storyViewed={chat.otherUser.storyViewed}
        />
        {chat.otherUser.isOnline && (
          <View style={[styles.onlineIndicator, { backgroundColor: theme.colors.success }]} />
        )}
      </View>

      <View style={styles.content}>
        <View style={styles.topRow}>
          <View style={styles.nameContainer}>
            <Text 
              style={[
                styles.name, 
                { 
                  color: theme.colors.text,
                  fontWeight: chat.hasUnread ? '600' : '400',
                }
              ]}
              numberOfLines={1}
            >
              {chat.otherUser.name}
            </Text>
            {chat.otherUser.isVerified && (
              <Ionicons 
                name="checkmark-circle" 
                size={16} 
                color={theme.colors.primary} 
                style={styles.verifiedIcon}
              />
            )}
          </View>
          
          <View style={styles.rightContent}>
            {chat.streakCount > 0 && (
              <StreakBadge 
                count={chat.streakCount} 
                isActive={true}
                showAnimation={chat.streakCount % 7 === 0}
              />
            )}
            {isStreakCooled && (
              <TouchableOpacity
                onPress={() => {
                  // Show streak cooled info
                }}
              >
                <StreakBadge 
                  count={chat.lastStreakCount} 
                  isActive={false}
                  showTooltip="Streak cooled"
                />
              </TouchableOpacity>
            )}
            <Text style={[styles.time, { color: theme.colors.textSecondary }]}>
              {formatTime(chat.lastMessageAt)}
            </Text>
          </View>
        </View>

        <View style={styles.bottomRow}>
          <Text 
            style={[
              styles.lastMessage, 
              { 
                color: chat.hasUnread ? theme.colors.text : theme.colors.textSecondary,
                fontWeight: chat.hasUnread ? '500' : '400',
              }
            ]}
            numberOfLines={1}
          >
            {chat.lastMessage.senderId === 'self' && (
              <Text style={{ color: theme.colors.textSecondary }}>You: </Text>
            )}
            {renderMessagePreview(chat.lastMessage)}
          </Text>
          
          {chat.unreadCount > 0 && (
            <View style={[styles.unreadBadge, { backgroundColor: theme.colors.primary }]}>
              <Text style={styles.unreadCount}>
                {chat.unreadCount > 99 ? '99+' : chat.unreadCount}
              </Text>
            </View>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
});

function renderMessagePreview(message: DateChat['lastMessage']): string {
  switch (message.type) {
    case 'text':
      return message.text || '';
    case 'photo':
      return '📷 Photo';
    case 'voice':
      return '🎤 Voice message';
    case 'reaction':
      return `Reacted ${message.reaction}`;
    default:
      return 'Message';
  }
}

function formatTime(date: Date): string {
  const now = new Date();
  const messageDate = new Date(date);
  const diff = now.getTime() - messageDate.getTime();
  
  const minutes = Math.floor(diff / (1000 * 60));
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  
  if (minutes < 60) {
    return minutes === 0 ? 'Now' : `${minutes}m`;
  } else if (hours < 24) {
    return `${hours}h`;
  } else if (days === 1) {
    return 'Yesterday';
  } else if (days < 7) {
    return `${days}d`;
  } else {
    return messageDate.toLocaleDateString();
  }
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    padding: 16,
    alignItems: 'center',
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
    borderWidth: 2,
    borderColor: 'white',
  },
  content: {
    flex: 1,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  nameContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  name: {
    fontSize: 16,
    marginRight: 4,
  },
  verifiedIcon: {
    marginLeft: 2,
  },
  rightContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  time: {
    fontSize: 13,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  lastMessage: {
    fontSize: 14,
    flex: 1,
    marginRight: 8,
  },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  unreadCount: {
    color: 'white',
    fontSize: 12,
    fontWeight: '600',
  },
});