import { useCallback, useState } from 'react';
import { apiClient } from '../services/api';
import { useToast } from './useToast';
import type { 
  DatingPoolPost, 
  DatingPoolFeedResponse,
  CreatePostRequest,
  PostComment
} from '@pepper/shared/types/pool';

export function useDatingPool() {
  const { showToast } = useToast();
  const [isLoading, setIsLoading] = useState(false);

  const fetchPoolFeed = useCallback(async (
    cursor?: string,
    limit: number = 20
  ): Promise<DatingPoolFeedResponse> => {
    try {
      const response = await apiClient.getDatingPoolFeed({ cursor, limit });
      return response;
    } catch (error) {
      showToast('Failed to load dating pool', 'error');
      throw error;
    }
  }, [showToast]);

  const createPost = useCallback(async (
    request: CreatePostRequest
  ): Promise<DatingPoolPost> => {
    setIsLoading(true);
    try {
      const post = await apiClient.createPoolPost(request);
      showToast('Post created! 🎉', 'success');
      return post;
    } catch (error) {
      showToast('Failed to create post', 'error');
      throw error;
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  const likePost = useCallback(async (postId: string): Promise<void> => {
    try {
      await apiClient.togglePostLike(postId);
    } catch (error) {
      showToast('Failed to like post', 'error');
      throw error;
    }
  }, [showToast]);

  const commentOnPost = useCallback(async (
    postId: string,
    comment: string
  ): Promise<PostComment> => {
    try {
      const newComment = await apiClient.addPostComment(postId, { text: comment });
      return newComment;
    } catch (error) {
      showToast('Failed to add comment', 'error');
      throw error;
    }
  }, [showToast]);

  const deletePost = useCallback(async (postId: string): Promise<void> => {
    try {
      await apiClient.deletePoolPost(postId);
      showToast('Post deleted', 'info');
    } catch (error) {
      showToast('Failed to delete post', 'error');
      throw error;
    }
  }, [showToast]);

  const reportPost = useCallback(async (
    postId: string,
    reason: string
  ): Promise<void> => {
    try {
      await apiClient.reportPost(postId, { reason });
      showToast('Post reported. Thank you for keeping the community safe.', 'success');
    } catch (error) {
      showToast('Failed to report post', 'error');
      throw error;
    }
  }, [showToast]);

  const getPostDetails = useCallback(async (
    postId: string
  ): Promise<DatingPoolPost> => {
    try {
      const post = await apiClient.getPoolPost(postId);
      return post;
    } catch (error) {
      showToast('Failed to load post', 'error');
      throw error;
    }
  }, [showToast]);

  return {
    isLoading,
    fetchPoolFeed,
    createPost,
    likePost,
    commentOnPost,
    deletePost,
    reportPost,
    getPostDetails,
  };
}