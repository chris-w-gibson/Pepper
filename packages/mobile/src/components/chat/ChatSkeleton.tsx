import React from 'react';
import { View, StyleSheet } from 'react-native';
import { SkeletonLoader, SkeletonMessage } from '@/components/common/SkeletonLoader';
import { useTheme } from '@/contexts/ThemeContext';

export function ChatSkeleton() {
  const { theme } = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      {/* Messages */}
      <View style={styles.messagesList}>
        <SkeletonMessage isMyMessage={false} />
        <SkeletonMessage isMyMessage={true} />
        <SkeletonMessage isMyMessage={false} />
        <SkeletonMessage isMyMessage={false} />
        <SkeletonMessage isMyMessage={true} />
        <SkeletonMessage isMyMessage={true} />
        <SkeletonMessage isMyMessage={false} />
      </View>

      {/* Input Bar */}
      <View style={[styles.inputBar, { backgroundColor: theme.colors.surface }]}>
        <SkeletonLoader variant="circle" width={32} height={32} />
        <SkeletonLoader
          width="70%"
          height={40}
          borderRadius={20}
          style={{ marginHorizontal: 12 }}
        />
        <SkeletonLoader variant="circle" width={40} height={40} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  messagesList: {
    flex: 1,
    paddingVertical: 16,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0, 0, 0, 0.1)',
  },
});
