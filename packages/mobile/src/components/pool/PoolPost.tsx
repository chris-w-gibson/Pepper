import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../contexts/ThemeContext';
import { Avatar } from '../common/Avatar';
import { DoubleTapHeart } from '../common/DoubleTapHeart';
import type { DatingPoolPost } from '@pepper/shared/types/pool';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface Props {
  post: DatingPoolPost;
  onLike: () => void;
  onComment: (comment: string) => void;
  onUserPress: (userId: string) => void;
}

export function PoolPost({ post, onLike, onComment, onUserPress }: Props) {
  const { theme } = useTheme();
  const [showCommentInput, setShowCommentInput] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [imageHeight, setImageHeight] = useState(SCREEN_WIDTH);
  
  const likeAnim = useRef(new Animated.Value(1)).current;
  const commentSlideAnim = useRef(new Animated.Value(0)).current;

  const handleLike = () => {
    // Animate like button
    Animated.sequence([
      Animated.timing(likeAnim, {
        toValue: 0.8,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.spring(likeAnim, {
        toValue: 1,
        tension: 50,
        friction: 5,
        useNativeDriver: true,
      }),
    ]).start();
    
    onLike();
  };

  const handleDoubleTap = () => {
    if (!post.isLiked) {
      handleLike();
    }
  };

  const toggleCommentInput = () => {
    const toValue = showCommentInput ? 0 : 1;
    
    Animated.timing(commentSlideAnim, {
      toValue,
      duration: 200,
      useNativeDriver: true,
    }).start();
    
    setShowCommentInput(!showCommentInput);
  };

  const submitComment = () => {
    if (commentText.trim()) {
      onComment(commentText.trim());
      setCommentText('');
      toggleCommentInput();
    }
  };

  const formatTimeAgo = (date: Date): string => {
    const now = new Date();
    const diff = now.getTime() - new Date(date).getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);
    
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days < 7) return `${days}d ago`;
    return new Date(date).toLocaleDateString();
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.card }]}>
      {/* Header */}
      <TouchableOpacity
        style={styles.header}
        onPress={() => onUserPress(post.user.id)}
        activeOpacity={0.7}
      >
        <Avatar
          size={40}
          uri={post.user.photoUrl}
          hasStory={post.user.hasActiveStory}
        />
        <View style={styles.headerText}>
          <View style={styles.nameRow}>
            <Text style={[styles.username, { color: theme.colors.text }]}>
              {post.user.name}
            </Text>
            {post.user.isVerified && (
              <Ionicons name="checkmark-circle" size={16} color={theme.colors.primary} />
            )}
          </View>
          <Text style={[styles.timestamp, { color: theme.colors.textSecondary }]}>
            {formatTimeAgo(post.createdAt)}
          </Text>
        </View>
      </TouchableOpacity>

      {/* Caption */}
      {post.caption && (
        <Text style={[styles.caption, { color: theme.colors.text }]}>
          {post.caption}
        </Text>
      )}

      {/* Media */}
      {post.media && (
        <DoubleTapHeart onDoubleTap={handleDoubleTap}>
          <Image
            source={{ uri: post.media.url }}
            style={[styles.media, { height: imageHeight }]}
            onLoad={(e) => {
              const { width, height } = e.nativeEvent.source;
              const aspectRatio = height / width;
              setImageHeight(SCREEN_WIDTH * aspectRatio);
            }}
          />
        </DoubleTapHeart>
      )}

      {/* Actions */}
      <View style={styles.actions}>
        <View style={styles.leftActions}>
          <TouchableOpacity onPress={handleLike} style={styles.actionButton}>
            <Animated.View style={{ transform: [{ scale: likeAnim }] }}>
              <Ionicons
                name={post.isLiked ? 'heart' : 'heart-outline'}
                size={26}
                color={post.isLiked ? theme.colors.error : theme.colors.text}
              />
            </Animated.View>
          </TouchableOpacity>
          
          <TouchableOpacity onPress={toggleCommentInput} style={styles.actionButton}>
            <Ionicons
              name="chatbubble-outline"
              size={24}
              color={theme.colors.text}
            />
          </TouchableOpacity>
          
          <TouchableOpacity style={styles.actionButton}>
            <Ionicons
              name="paper-plane-outline"
              size={24}
              color={theme.colors.text}
            />
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.actionButton}>
          <Ionicons
            name="bookmark-outline"
            size={24}
            color={theme.colors.text}
          />
        </TouchableOpacity>
      </View>

      {/* Like Count */}
      {post.likeCount > 0 && (
        <TouchableOpacity style={styles.likeCount}>
          <Text style={[styles.likeText, { color: theme.colors.text }]}>
            {post.likeCount} {post.likeCount === 1 ? 'like' : 'likes'}
          </Text>
        </TouchableOpacity>
      )}

      {/* Recent Comments */}
      {post.recentComments && post.recentComments.length > 0 && (
        <View style={styles.comments}>
          {post.recentComments.map((comment) => (
            <View key={comment.id} style={styles.comment}>
              <Text style={[styles.commentText, { color: theme.colors.text }]}>
                <Text style={styles.commentUsername}>{comment.user.name}</Text>
                {' '}{comment.text}
              </Text>
            </View>
          ))}
          {post.commentCount > 3 && (
            <TouchableOpacity>
              <Text style={[styles.viewAllComments, { color: theme.colors.textSecondary }]}>
                View all {post.commentCount} comments
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Comment Input */}
      <Animated.View
        style={[
          styles.commentInputContainer,
          {
            opacity: commentSlideAnim,
            transform: [{
              translateY: commentSlideAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [20, 0],
              }),
            }],
            maxHeight: commentSlideAnim.interpolate({
              inputRange: [0, 1],
              outputRange: [0, 100],
            }),
          },
        ]}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.commentInput, { borderColor: theme.colors.border }]}>
            <TextInput
              style={[styles.commentTextInput, { color: theme.colors.text }]}
              placeholder="Add a comment..."
              placeholderTextColor={theme.colors.textSecondary}
              value={commentText}
              onChangeText={setCommentText}
              onSubmitEditing={submitComment}
              returnKeyType="send"
            />
            <TouchableOpacity
              onPress={submitComment}
              disabled={!commentText.trim()}
            >
              <Ionicons
                name="send"
                size={20}
                color={commentText.trim() ? theme.colors.primary : theme.colors.disabled}
              />
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
    marginHorizontal: 16,
    borderRadius: 12,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 3,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
  },
  headerText: {
    marginLeft: 12,
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  username: {
    fontSize: 16,
    fontWeight: '600',
  },
  timestamp: {
    fontSize: 13,
    marginTop: 2,
  },
  caption: {
    paddingHorizontal: 12,
    paddingBottom: 12,
    fontSize: 15,
    lineHeight: 20,
  },
  media: {
    width: SCREEN_WIDTH - 32,
    resizeMode: 'cover',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  leftActions: {
    flexDirection: 'row',
    gap: 12,
  },
  actionButton: {
    padding: 4,
  },
  likeCount: {
    paddingHorizontal: 12,
    paddingBottom: 4,
  },
  likeText: {
    fontSize: 14,
    fontWeight: '600',
  },
  comments: {
    paddingHorizontal: 12,
    paddingBottom: 12,
  },
  comment: {
    marginBottom: 4,
  },
  commentText: {
    fontSize: 14,
    lineHeight: 18,
  },
  commentUsername: {
    fontWeight: '600',
  },
  viewAllComments: {
    fontSize: 14,
    marginTop: 4,
  },
  commentInputContainer: {
    overflow: 'hidden',
  },
  commentInput: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  commentTextInput: {
    flex: 1,
    fontSize: 14,
    marginRight: 8,
  },
});