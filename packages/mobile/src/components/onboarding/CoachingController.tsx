import React, { useState, useEffect, useCallback } from 'react';
import { CoachingBubble } from './CoachingBubble';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface CoachingStep {
  id: string;
  title: string;
  message: string;
  targetRef?: React.RefObject<any>;
  position?: 'top' | 'bottom' | 'left' | 'right';
  showArrow?: boolean;
  triggerDelay?: number;
}

interface Props {
  steps: CoachingStep[];
  onComplete?: () => void;
  sequenceId: string;
}

export function CoachingController({ steps, onComplete, sequenceId }: Props) {
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [isActive, setIsActive] = useState(false);

  useEffect(() => {
    checkAndStart();
  }, []);

  const checkAndStart = async () => {
    const storageKey = `coaching_sequence_${sequenceId}_completed`;
    const hasCompleted = await AsyncStorage.getItem(storageKey);
    
    if (!hasCompleted && steps.length > 0) {
      setIsActive(true);
    }
  };

  const handleStepComplete = useCallback(() => {
    if (currentStepIndex < steps.length - 1) {
      setCurrentStepIndex(prev => prev + 1);
    } else {
      completeSequence();
    }
  }, [currentStepIndex, steps.length]);

  const handleStepDismiss = useCallback(() => {
    completeSequence();
  }, []);

  const completeSequence = async () => {
    setIsActive(false);
    const storageKey = `coaching_sequence_${sequenceId}_completed`;
    await AsyncStorage.setItem(storageKey, 'true');
    onComplete?.();
  };

  if (!isActive || steps.length === 0) return null;

  const currentStep = steps[currentStepIndex];

  return (
    <CoachingBubble
      key={currentStep.id}
      {...currentStep}
      onComplete={handleStepComplete}
      onDismiss={handleStepDismiss}
    />
  );
}

// Preset coaching sequences for different features
export const COACHING_SEQUENCES = {
  discoveryFeed: [
    {
      id: 'discovery_welcome',
      title: 'Welcome to Discovery! 🎉',
      message: 'This is where you find amazing people to connect with. Swipe through profiles and build your dating pool!',
      position: 'center' as const,
      showArrow: false,
    },
    {
      id: 'discovery_enter_pool',
      title: 'Build Your Dating Pool',
      message: 'Tap "Enter Pool" to follow someone. You\'ll see their posts in your Dating Pool feed!',
      position: 'bottom' as const,
    },
    {
      id: 'discovery_spice_up',
      title: 'Send a Spicy Message! 🌶️',
      message: 'Use peppers to send a message that stands out. If they don\'t respond in 72 hours, you get your pepper back!',
      position: 'bottom' as const,
    },
  ],
  
  datesInbox: [
    {
      id: 'dates_streaks',
      title: 'Keep the Fire Alive! 🔥',
      message: 'See those flame badges? They show your chat streaks. Keep chatting daily to grow your streak!',
      position: 'top' as const,
    },
    {
      id: 'dates_archive',
      title: 'Stay Organized',
      message: 'Swipe left on any chat to archive it. You can always find archived chats later!',
      position: 'center' as const,
      showArrow: false,
    },
  ],
  
  pepperBalance: [
    {
      id: 'pepper_intro',
      title: 'Your Pepper Balance 🌶️',
      message: 'Peppers are the spice of Pepper! Use them to send standout messages and unlock special features.',
      position: 'bottom' as const,
    },
    {
      id: 'pepper_earn',
      title: 'Earn More Peppers',
      message: 'Complete daily tasks, maintain streaks, and engage with the community to earn free peppers!',
      position: 'top' as const,
    },
  ],
  
  avatarDrawer: [
    {
      id: 'drawer_journey',
      title: 'Your Spark Journey ✨',
      message: 'Track your dating milestones and see how your persona evolves over time!',
      position: 'right' as const,
    },
    {
      id: 'drawer_badges',
      title: 'Show Off Your Badges',
      message: 'Earn badges for different achievements and showcase your favorites on your profile!',
      position: 'right' as const,
    },
  ],
};