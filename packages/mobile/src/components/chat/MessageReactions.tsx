import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated } from 'react-native';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';
import { haptic } from '@/services/haptics';

interface MessageReactionsProps {
  reactions?: Record<string, string[]>;
  onPressReaction: (emoji: string) => void;
  isMyMessage: boolean;
}

export function MessageReactions({
  reactions,
  onPressReaction,
  isMyMessage,
}: MessageReactionsProps) {
  const { theme } = useTheme();
  const { user } = useAuth();
  const scaleAnims = React.useRef<Record<string, Animated.Value>>({}).current;

  if (!reactions || Object.keys(reactions).length === 0) return null;

  const handlePress = (emoji: string) => {
    haptic.light();

    // Animate the reaction
    if (!scaleAnims[emoji]) {
      scaleAnims[emoji] = new Animated.Value(1);
    }

    Animated.sequence([
      Animated.timing(scaleAnims[emoji], {
        toValue: 1.2,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.spring(scaleAnims[emoji], {
        toValue: 1,
        useNativeDriver: true,
        friction: 5,
        tension: 40,
      }),
    ]).start();

    onPressReaction(emoji);
  };

  return (
    <View style={[styles.container, isMyMessage ? styles.containerRight : styles.containerLeft]}>
      {Object.entries(reactions).map(([emoji, userIds]) => {
        const hasReacted = user?.id && userIds.includes(user.id);
        const count = userIds.length;

        if (!scaleAnims[emoji]) {
          scaleAnims[emoji] = new Animated.Value(1);
        }

        return (
          <Animated.View
            key={emoji}
            style={{
              transform: [{ scale: scaleAnims[emoji] }],
            }}
          >
            <TouchableOpacity
              style={[
                styles.reaction,
                {
                  backgroundColor: hasReacted ? theme.colors.primary + '20' : theme.colors.surface,
                  borderColor: hasReacted ? theme.colors.primary : theme.colors.border,
                },
              ]}
              onPress={() => handlePress(emoji)}
            >
              <Text style={styles.emoji}>{emoji}</Text>
              {count > 1 && (
                <Text
                  style={[
                    styles.count,
                    {
                      color: hasReacted ? theme.colors.primary : theme.colors.textSecondary,
                    },
                  ]}
                >
                  {count}
                </Text>
              )}
            </TouchableOpacity>
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 4,
    gap: 4,
  },
  containerLeft: {
    justifyContent: 'flex-start',
  },
  containerRight: {
    justifyContent: 'flex-end',
  },
  reaction: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 14,
    borderWidth: 1,
  },
  emoji: {
    fontSize: 16,
  },
  count: {
    fontSize: 12,
    marginLeft: 4,
    fontWeight: '600',
  },
});
