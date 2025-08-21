import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/contexts/ThemeContext';
import { Avatar } from '@/components/common/Avatar';
import { apiClient } from '@/services/api';
import { haptic } from '@/services/haptics';
import type { User } from '@/types';

interface BlockedUser {
  id: string;
  user: User;
  blockedAt: string;
}

export function BlockedUsersScreen() {
  const { theme } = useTheme();
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);

  // Fetch blocked users
  const {
    data: blockedUsers,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['blocked-users'],
    queryFn: async () => {
      const response = await apiClient.getBlockedUsers();
      return response.data.blockedUsers as BlockedUser[];
    },
  });

  // Unblock user mutation
  const unblockMutation = useMutation({
    mutationFn: (userId: string) => apiClient.unblockUser(userId),
    onSuccess: (_, userId) => {
      haptic.success();
      queryClient.invalidateQueries({ queryKey: ['blocked-users'] });
      Alert.alert('User Unblocked', 'You can now interact with this user again.');
    },
    onError: () => {
      haptic.error();
      Alert.alert('Error', 'Failed to unblock user. Please try again.');
    },
  });

  const handleUnblock = (user: User) => {
    Alert.alert('Unblock User', `Are you sure you want to unblock ${user.username}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Unblock',
        onPress: () => unblockMutation.mutate(user.id),
        style: 'destructive',
      },
    ]);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  const renderBlockedUser = ({ item }: { item: BlockedUser }) => {
    const { user } = item;
    const blockedDate = new Date(item.blockedAt).toLocaleDateString();

    return (
      <View style={[styles.userItem, { backgroundColor: theme.colors.surface }]}>
        <Avatar size={50} name={user.username} />
        <View style={styles.userInfo}>
          <Text style={[styles.username, { color: theme.colors.text }]}>{user.username}</Text>
          <Text style={[styles.blockedDate, { color: theme.colors.textSecondary }]}>
            Blocked on {blockedDate}
          </Text>
        </View>
        <TouchableOpacity
          style={[styles.unblockButton, { backgroundColor: theme.colors.primary }]}
          onPress={() => handleUnblock(user)}
        >
          <Text style={styles.unblockText}>Unblock</Text>
        </TouchableOpacity>
      </View>
    );
  };

  if (isLoading) {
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
          Failed to load blocked users
        </Text>
        <TouchableOpacity style={styles.retryButton} onPress={() => refetch()}>
          <Text style={[styles.retryText, { color: theme.colors.primary }]}>Try Again</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      {blockedUsers && blockedUsers.length > 0 ? (
        <FlatList
          data={blockedUsers}
          renderItem={renderBlockedUser}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          refreshing={refreshing}
          onRefresh={onRefresh}
        />
      ) : (
        <View style={styles.emptyContainer}>
          <Ionicons name="hand-left" size={80} color={theme.colors.textSecondary} />
          <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>No Blocked Users</Text>
          <Text style={[styles.emptyText, { color: theme.colors.textSecondary }]}>
            You haven't blocked anyone yet
          </Text>
        </View>
      )}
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
    padding: 20,
  },
  listContent: {
    paddingVertical: 16,
  },
  userItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    marginHorizontal: 16,
    borderRadius: 12,
  },
  userInfo: {
    flex: 1,
    marginLeft: 12,
  },
  username: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  blockedDate: {
    fontSize: 14,
  },
  unblockButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  unblockText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  separator: {
    height: 12,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '600',
    marginTop: 16,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 16,
    textAlign: 'center',
  },
  errorText: {
    fontSize: 16,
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
