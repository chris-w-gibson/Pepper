import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useRoute, useNavigation } from '@react-navigation/native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { format, isToday, isYesterday } from 'date-fns';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';
import { Avatar } from '@/components/common/Avatar';
import { apiClient } from '@/services/api';
import { useWebSocket } from '@/hooks/useWebSocket';
import { ReactionPicker } from '@/components/chat/ReactionPicker';
import { MessageReactions } from '@/components/chat/MessageReactions';
import { ChatSkeleton } from '@/components/chat/ChatSkeleton';
import { VoiceRecorder } from '@/components/chat/VoiceRecorder';
import { VoiceMessage } from '@/components/chat/VoiceMessage';
import { PhotoPicker } from '@/components/chat/PhotoPicker';
import { ImageMessage } from '@/components/chat/ImageMessage';
import { ProfileActionsSheet } from '@/components/modals/ProfileActionsSheet';
import { BlockModal } from '@/components/modals/BlockModal';
import { ReportModal } from '@/components/modals/ReportModal';
import type { ReportReason } from '@/components/modals/ReportModal';
import { haptic } from '@/services/haptics';
import type { Message } from '@/types';
import type { RouteProp } from '@react-navigation/core';
import type { MainStackParamList } from '@/navigation/types';

type ChatRouteProp = RouteProp<MainStackParamList, 'Chat'>;

export function ChatScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const route = useRoute<ChatRouteProp>();
  const navigation = useNavigation();
  const queryClient = useQueryClient();
  const flatListRef = useRef<FlatList>(null);

  const { matchId } = route.params;
  const [message, setMessage] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [otherUserTyping, setOtherUserTyping] = useState(false);
  const [reactionPickerVisible, setReactionPickerVisible] = useState(false);
  const [selectedMessage, setSelectedMessage] = useState<Message | null>(null);
  const [messagePosition, setMessagePosition] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [actionsSheetVisible, setActionsSheetVisible] = useState(false);
  const [blockModalVisible, setBlockModalVisible] = useState(false);
  const [reportModalVisible, setReportModalVisible] = useState(false);

  // Fetch messages
  const { data, isLoading, error } = useQuery({
    queryKey: ['messages', matchId],
    queryFn: async () => {
      // First get match details to get conversationId
      const matchResponse = await apiClient.request({
        method: 'GET',
        url: `/social/matches/${matchId}`,
      });

      const conversationId = matchResponse.data.conversationId;

      // Then fetch messages
      const messagesResponse = await apiClient.getMessages(conversationId);
      return {
        conversationId,
        messages: messagesResponse.data.messages as Message[],
        otherUser: matchResponse.data.otherUser,
      };
    },
  });

  const conversationId = data?.conversationId;
  const messages = data?.messages || [];
  const otherUser = data?.otherUser;

  // Set up header with menu button
  useEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <TouchableOpacity
          onPress={() => {
            haptic.light();
            setActionsSheetVisible(true);
          }}
          style={{ paddingHorizontal: 16 }}
        >
          <Ionicons name="ellipsis-vertical" size={24} color={theme.colors.text} />
        </TouchableOpacity>
      ),
    });
  }, [navigation, theme]);

  // WebSocket connection for real-time messages
  const { sendMessage: sendWebSocketMessage } = useWebSocket({
    onMessage: (event) => {
      const data = JSON.parse(event.data);

      if (data.type === 'new_message' && data.conversationId === conversationId) {
        // Add new message to the list
        queryClient.setQueryData(['messages', matchId], (old: any) => ({
          ...old,
          messages: [...old.messages, data.message],
        }));

        // Mark as read if it's from the other user
        if (data.message.senderId !== user?.id) {
          markAsRead.mutate(data.message.id);
        }
      } else if (data.type === 'typing' && data.conversationId === conversationId) {
        setOtherUserTyping(data.isTyping);
      } else if (data.type === 'reaction_update' && data.conversationId === conversationId) {
        // Update reactions for the message
        queryClient.setQueryData(['messages', matchId], (old: any) => ({
          ...old,
          messages: old.messages.map((msg: Message) =>
            msg.id === data.messageId ? { ...msg, reactions: data.reactions } : msg,
          ),
        }));
      }
    },
  });

  // Send message mutation
  const sendMessageMutation = useMutation({
    mutationFn: async (content: string) => {
      if (!conversationId) throw new Error('No conversation ID');
      return apiClient.sendMessage(conversationId, content);
    },
    onSuccess: (response) => {
      // Add message to the list
      queryClient.setQueryData(['messages', matchId], (old: any) => ({
        ...old,
        messages: [...old.messages, response.data.message],
      }));

      // Update last message in matches list
      queryClient.invalidateQueries({ queryKey: ['matches'] });
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
  });

  // Send voice message mutation
  const sendVoiceMessageMutation = useMutation({
    mutationFn: async ({ audioUri, duration }: { audioUri: string; duration: number }) => {
      if (!conversationId) throw new Error('No conversation ID');
      return apiClient.sendVoiceMessage(conversationId, audioUri, duration);
    },
    onSuccess: (response) => {
      // Add message to the list
      queryClient.setQueryData(['messages', matchId], (old: any) => ({
        ...old,
        messages: [...old.messages, response.data.message],
      }));

      // Update last message in matches list
      queryClient.invalidateQueries({ queryKey: ['matches'] });
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
  });

  // Send image message mutation
  const sendImageMessageMutation = useMutation({
    mutationFn: async (imageUri: string) => {
      if (!conversationId) throw new Error('No conversation ID');
      return apiClient.sendImageMessage(conversationId, imageUri);
    },
    onSuccess: (response) => {
      // Add message to the list
      queryClient.setQueryData(['messages', matchId], (old: any) => ({
        ...old,
        messages: [...old.messages, response.data.message],
      }));

      // Update last message in matches list
      queryClient.invalidateQueries({ queryKey: ['matches'] });
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
  });

  // Block user mutation
  const blockUserMutation = useMutation({
    mutationFn: () => apiClient.blockUser(otherUser?.id || ''),
    onSuccess: () => {
      haptic.success();
      Alert.alert(
        'User Blocked',
        `${otherUser?.username} has been blocked successfully.`,
        [
          {
            text: 'OK',
            onPress: () => navigation.goBack(),
          },
        ],
      );
    },
    onError: () => {
      haptic.error();
      Alert.alert('Error', 'Failed to block user. Please try again.');
    },
  });

  // Report user mutation
  const reportUserMutation = useMutation({
    mutationFn: ({ reason, details }: { reason: ReportReason; details?: string }) =>
      apiClient.reportUser(otherUser?.id || '', reason, details),
    onSuccess: () => {
      haptic.success();
      Alert.alert(
        'Report Submitted',
        'Thank you for your report. We will review it and take appropriate action.',
        [{ text: 'OK' }],
      );
    },
    onError: () => {
      haptic.error();
      Alert.alert('Error', 'Failed to submit report. Please try again.');
    },
  });

  // Mark message as read mutation
  const markAsRead = useMutation({
    mutationFn: (messageId: string) =>
      apiClient.request({
        method: 'PUT',
        url: `/messages/${messageId}/read`,
      }),
  });

  // Add/remove reaction mutation
  const toggleReactionMutation = useMutation({
    mutationFn: async ({ messageId, emoji }: { messageId: string; emoji: string }) => {
      return apiClient.request({
        method: 'POST',
        url: `/messages/${messageId}/reactions`,
        data: { emoji },
      });
    },
    onSuccess: (response, { messageId }) => {
      // Update local state immediately
      queryClient.setQueryData(['messages', matchId], (old: any) => ({
        ...old,
        messages: old.messages.map((msg: Message) =>
          msg.id === messageId ? { ...msg, reactions: response.data.reactions } : msg,
        ),
      }));
    },
  });

  // Typing indicator
  const typingTimeoutRef = useRef<NodeJS.Timeout>();

  const handleTyping = useCallback(() => {
    if (!isTyping && conversationId) {
      setIsTyping(true);
      sendWebSocketMessage({
        type: 'typing',
        conversationId,
        isTyping: true,
      });
    }

    // Clear existing timeout
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    // Set new timeout
    typingTimeoutRef.current = setTimeout(() => {
      setIsTyping(false);
      if (conversationId) {
        sendWebSocketMessage({
          type: 'typing',
          conversationId,
          isTyping: false,
        });
      }
    }, 3000);
  }, [isTyping, conversationId, sendWebSocketMessage]);

  const handleSend = async () => {
    if (!message.trim()) return;

    const messageContent = message;
    setMessage('');

    // Stop typing indicator
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    setIsTyping(false);

    try {
      await sendMessageMutation.mutateAsync(messageContent);
    } catch (error) {
      Alert.alert('Error', 'Failed to send message');
      setMessage(messageContent); // Restore message
    }
  };

  const handleSpiceMessage = () => {
    Alert.alert(
      'Send Spice Message',
      "Spice messages cost 1 Pepper and allow you to message someone who hasn't matched with you yet.",
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Send Spice',
          onPress: async () => {
            // TODO: Implement spice message
            console.log('Send spice message');
          },
        },
      ],
    );
  };

  const handleSendVoiceMessage = async (audioUri: string, duration: number) => {
    try {
      await sendVoiceMessageMutation.mutateAsync({ audioUri, duration });
    } catch (error) {
      Alert.alert('Error', 'Failed to send voice message');
    }
  };

  const handleSelectPhoto = async (imageUri: string) => {
    try {
      await sendImageMessageMutation.mutateAsync(imageUri);
    } catch (error) {
      Alert.alert('Error', 'Failed to send photo');
    }
  };

  const handleProfileAction = (actionId: string) => {
    switch (actionId) {
      case 'block':
        setBlockModalVisible(true);
        break;
      case 'report':
        setReportModalVisible(true);
        break;
      case 'share':
        // TODO: Implement share functionality
        Alert.alert('Share', 'Share functionality coming soon!');
        break;
    }
  };

  const handleBlockConfirm = () => {
    setBlockModalVisible(false);
    blockUserMutation.mutate();
  };

  const handleReportSubmit = (reason: ReportReason, details?: string) => {
    setReportModalVisible(false);
    reportUserMutation.mutate({ reason, details });
  };

  const handleLongPressMessage = useCallback((msg: Message, event: any) => {
    haptic.medium();

    // Get the position of the message
    const { pageX, pageY } = event.nativeEvent;
    setMessagePosition({ x: pageX, y: pageY });
    setSelectedMessage(msg);
    setReactionPickerVisible(true);
  }, []);

  const handleSelectReaction = useCallback(
    async (emoji: string) => {
      if (!selectedMessage) return;

      await toggleReactionMutation.mutateAsync({
        messageId: selectedMessage.id,
        emoji,
      });

      setSelectedMessage(null);
    },
    [selectedMessage, toggleReactionMutation],
  );

  const handlePressReaction = useCallback(
    async (messageId: string, emoji: string) => {
      await toggleReactionMutation.mutateAsync({
        messageId,
        emoji,
      });
    },
    [toggleReactionMutation],
  );

  const formatMessageTime = (timestamp: string) => {
    const date = new Date(timestamp);

    if (isToday(date)) {
      return format(date, 'h:mm a');
    } else if (isYesterday(date)) {
      return `Yesterday ${format(date, 'h:mm a')}`;
    } else {
      return format(date, 'MMM d, h:mm a');
    }
  };

  const renderMessage = ({ item }: { item: Message }) => {
    const isMyMessage = item.senderId === user?.id;

    return (
      <TouchableOpacity
        activeOpacity={0.8}
        onLongPress={(event) => handleLongPressMessage(item, event)}
        style={[
          styles.messageContainer,
          isMyMessage ? styles.myMessageContainer : styles.otherMessageContainer,
        ]}
      >
        {!isMyMessage && otherUser && (
          <Avatar
            uri={otherUser.profile?.photoUrls?.[0]}
            name={otherUser.username}
            size="small"
            style={styles.messageAvatar}
          />
        )}

        <View>
          <View
            style={[
              styles.messageBubble,
              isMyMessage ? styles.myMessageBubble : styles.otherMessageBubble,
              item.type === 'voice' ? styles.voiceMessageBubble : {},
              item.type === 'image' ? styles.imageMessageBubble : {},
              { backgroundColor: isMyMessage ? theme.colors.primary : theme.colors.surface },
            ]}
          >
            {item.isSpiceMessage && (
              <View style={styles.spiceIndicator}>
                <Ionicons name="flame" size={12} color="#FFE66D" />
                <Text style={styles.spiceText}>Spice</Text>
              </View>
            )}

            {item.type === 'voice' && item.voiceMessage ? (
              <VoiceMessage
                uri={item.voiceMessage.uri}
                duration={item.voiceMessage.duration}
                isMyMessage={isMyMessage}
              />
            ) : item.type === 'image' && item.imageMessage ? (
              <ImageMessage
                uri={item.imageMessage.uri}
                width={item.imageMessage.width}
                height={item.imageMessage.height}
                isMyMessage={isMyMessage}
              />
            ) : (
              <Text
                style={[styles.messageText, { color: isMyMessage ? '#FFFFFF' : theme.colors.text }]}
              >
                {item.content}
              </Text>
            )}

            <Text
              style={[
                styles.messageTime,
                { color: isMyMessage ? 'rgba(255,255,255,0.7)' : theme.colors.textSecondary },
              ]}
            >
              {formatMessageTime(item.createdAt)}
              {isMyMessage && item.readAt && ' • Read'}
            </Text>
          </View>

          <MessageReactions
            reactions={item.reactions}
            onPressReaction={(emoji) => handlePressReaction(item.id, emoji)}
            isMyMessage={isMyMessage}
          />
        </View>
      </TouchableOpacity>
    );
  };

  useEffect(() => {
    // Join conversation room
    if (conversationId) {
      sendWebSocketMessage({
        type: 'join_conversation',
        conversationId,
      });
    }

    return () => {
      // Leave conversation room
      if (conversationId) {
        sendWebSocketMessage({
          type: 'leave_conversation',
          conversationId,
        });
      }
    };
  }, [conversationId, sendWebSocketMessage]);

  if (isLoading) {
    return <ChatSkeleton />;
  }

  if (error) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: theme.colors.background }]}>
        <Text style={[styles.errorText, { color: theme.colors.text }]}>
          Failed to load messages
        </Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={90}
    >
      <FlatList
        ref={flatListRef}
        data={messages}
        renderItem={renderMessage}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.messagesList}
        inverted
        onContentSizeChange={() => flatListRef.current?.scrollToEnd()}
      />

      <ReactionPicker
        visible={reactionPickerVisible}
        onClose={() => setReactionPickerVisible(false)}
        onSelectReaction={handleSelectReaction}
        messagePosition={messagePosition}
      />

      {otherUserTyping && (
        <View style={styles.typingIndicator}>
          <Text style={[styles.typingText, { color: theme.colors.textSecondary }]}>
            {otherUser?.username} is typing...
          </Text>
        </View>
      )}

      <View style={[styles.inputContainer, { backgroundColor: theme.colors.surface }]}>
        <TouchableOpacity style={styles.iconButton} onPress={handleSpiceMessage}>
          <Ionicons name="flame" size={24} color={theme.colors.primary} />
        </TouchableOpacity>

        <PhotoPicker onSelectPhoto={handleSelectPhoto} />

        <TextInput
          style={[styles.input, { color: theme.colors.text }]}
          placeholder="Type a message..."
          placeholderTextColor={theme.colors.textSecondary}
          value={message}
          onChangeText={(text) => {
            setMessage(text);
            handleTyping();
          }}
          onSubmitEditing={handleSend}
          returnKeyType="send"
          multiline
          maxLength={500}
        />

        {message.trim() ? (
          <TouchableOpacity
            style={[styles.sendButton, { backgroundColor: theme.colors.primary }]}
            onPress={handleSend}
          >
            <Ionicons name="send" size={20} color="#FFFFFF" />
          </TouchableOpacity>
        ) : (
          <VoiceRecorder onSendVoiceMessage={handleSendVoiceMessage} />
        )}
      </View>

      {/* Action Modals */}
      <ProfileActionsSheet
        visible={actionsSheetVisible}
        onClose={() => setActionsSheetVisible(false)}
        onAction={handleProfileAction}
        userName={otherUser?.username || ''}
      />

      <BlockModal
        visible={blockModalVisible}
        onClose={() => setBlockModalVisible(false)}
        onConfirm={handleBlockConfirm}
        userName={otherUser?.username || ''}
        isLoading={blockUserMutation.isPending}
      />

      <ReportModal
        visible={reportModalVisible}
        onClose={() => setReportModalVisible(false)}
        onSubmit={handleReportSubmit}
        userName={otherUser?.username || ''}
        isLoading={reportUserMutation.isPending}
      />
    </KeyboardAvoidingView>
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
  },
  messagesList: {
    padding: 16,
  },
  messageContainer: {
    marginVertical: 4,
  },
  myMessageContainer: {
    alignItems: 'flex-end',
  },
  otherMessageContainer: {
    alignItems: 'flex-start',
    flexDirection: 'row',
  },
  messageAvatar: {
    marginRight: 8,
    marginTop: 4,
  },
  messageBubble: {
    maxWidth: '75%',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
  },
  voiceMessageBubble: {
    paddingHorizontal: 0,
    paddingVertical: 0,
  },
  imageMessageBubble: {
    paddingHorizontal: 0,
    paddingVertical: 0,
    backgroundColor: 'transparent',
  },
  myMessageBubble: {
    borderBottomRightRadius: 4,
  },
  otherMessageBubble: {
    borderBottomLeftRadius: 4,
  },
  spiceIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  spiceText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFE66D',
    marginLeft: 4,
  },
  messageText: {
    fontSize: 16,
    lineHeight: 22,
  },
  messageTime: {
    fontSize: 12,
    marginTop: 4,
  },
  dateSeparator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 16,
  },
  dateLine: {
    flex: 1,
    height: 1,
  },
  dateText: {
    fontSize: 12,
    marginHorizontal: 16,
  },
  typingIndicator: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  typingText: {
    fontSize: 14,
    fontStyle: 'italic',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.1)',
  },
  iconButton: {
    padding: 8,
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 100,
    marginHorizontal: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 16,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    fontSize: 16,
  },
});
