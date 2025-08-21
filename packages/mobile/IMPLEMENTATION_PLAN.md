# Pepper Mobile App - UI/UX Implementation Plan

## 🎯 Executive Summary
This implementation plan focuses on high-impact UI/UX enhancements that can be delivered in 2-week sprints, prioritizing user engagement and retention.

## 📅 Sprint 1: Core Interaction Enhancements (Week 1-2)

### 1. Discovery Screen - Undo & Enhanced Gestures

#### Task 1.1: Implement Undo Functionality
**File**: `/src/screens/main/DiscoveryScreen.tsx`

```typescript
// Add to component state
const [swipeHistory, setSwipeHistory] = useState<SwipeAction[]>([]);
const MAX_UNDO_HISTORY = 5;

// New undo handler
const handleUndo = async () => {
  if (swipeHistory.length === 0) return;
  
  const lastAction = swipeHistory[swipeHistory.length - 1];
  // Animate card back
  // Restore profile to stack
  // Call API to reverse action
  
  setSwipeHistory(prev => prev.slice(0, -1));
};
```

**UI Addition**:
```jsx
{swipeHistory.length > 0 && (
  <TouchableOpacity 
    style={styles.undoButton}
    onPress={handleUndo}
  >
    <Ionicons name="arrow-undo" size={24} color="#FFE66D" />
  </TouchableOpacity>
)}
```

#### Task 1.2: Add Super Like Animation
**Implementation**:
- Swipe up gesture detection
- Star burst particle effect using Lottie
- Special API endpoint for super likes
- Haptic feedback integration

#### Task 1.3: Profile Preview on Long Press
**Implementation**:
- Gesture handler for long press
- Modal presentation with spring animation
- Lazy load additional profile data
- Blur background effect

### 2. Enhanced Loading States

#### Task 2.1: Implement Skeleton Screens
**New Component**: `/src/components/common/SkeletonLoader.tsx`

```typescript
export const ProfileSkeleton = () => (
  <View style={styles.container}>
    <Animated.View style={[styles.skeleton, animatedStyle]}>
      <View style={styles.avatar} />
      <View style={styles.title} />
      <View style={styles.line} />
      <View style={styles.line} />
    </Animated.View>
  </View>
);
```

Apply to:
- Discovery card loading
- Profile screen loading
- Matches grid loading
- Messages list loading

### 3. Haptic Feedback System

#### Task 3.1: Create Haptic Service
**New File**: `/src/services/haptics.ts`

```typescript
import * as Haptics from 'expo-haptics';

export const haptic = {
  light: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  medium: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
  heavy: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy),
  success: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  warning: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
  error: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
};
```

Apply to:
- Tab switches
- Swipe actions
- Button presses
- Pull to refresh
- Error states

### 4. Message Reactions

#### Task 4.1: Add Reaction Component
**Update**: `/src/screens/main/ChatScreen.tsx`

```typescript
const MessageReactions = ({ messageId, reactions }) => (
  <View style={styles.reactions}>
    {reactions.map(reaction => (
      <TouchableOpacity
        key={reaction.emoji}
        onPress={() => toggleReaction(messageId, reaction.emoji)}
        style={styles.reactionBubble}
      >
        <Text>{reaction.emoji} {reaction.count}</Text>
      </TouchableOpacity>
    ))}
  </View>
);
```

Features:
- Long press to show reaction picker
- Animate reaction addition
- Real-time sync via WebSocket

## 📅 Sprint 2: Visual Polish & Animations (Week 3-4)

### 1. Enhanced Profile Cards

#### Task 1.1: Interest Tags with Colors
**Update**: Profile display components

```typescript
const InterestTag = ({ interest, color }) => (
  <View style={[styles.tag, { backgroundColor: color + '20' }]}>
    <Text style={[styles.tagText, { color }]}>{interest}</Text>
  </View>
);
```

#### Task 1.2: Animated Progress Indicators
- Profile completeness with animated fill
- Pepper jar filling animation
- Task progress visualization

### 2. Pepper Economy Visualization

#### Task 2.1: Animated Pepper Jar
**New Component**: `/src/components/PepperJar.tsx`

Features:
- Glass morphism effect
- Animated pepper particles
- Fill level animation
- Milestone celebrations

#### Task 2.2: Daily Spin Wheel
**New Screen**: `/src/screens/main/SpinWheelScreen.tsx`

Features:
- Canvas-based wheel rendering
- Physics-based spinning
- Reward animation
- Daily limit enforcement

### 3. Match Grid Enhancements

#### Task 3.1: Categorized Matches
Update `MatchesScreen` to group by:
- New matches (last 24h)
- Active conversations
- Inactive matches
- Suggested rematches

#### Task 3.2: Match Insights
Add compatibility calculation:
- Common interests score
- Communication style match
- Activity pattern alignment

## 📅 Sprint 3: Advanced Features (Week 5-6)

### 1. Voice Messages

#### Task 1.1: Audio Recording Component
**New Component**: `/src/components/VoiceRecorder.tsx`

Features:
- Hold to record
- Waveform visualization
- Playback controls
- Audio compression

### 2. Smart Features

#### Task 2.1: AI-Powered Suggestions
- Conversation starters based on profiles
- Smart reply suggestions
- Photo selection recommendations

#### Task 2.2: Advanced Filtering
- Multi-select interest filters
- Slider components for age/distance
- Save filter presets

## 🔧 Technical Implementation Details

### Animation Library Setup

#### Install Dependencies
```bash
npm install react-native-reanimated@3 lottie-react-native react-native-gesture-handler
```

#### Configure Reanimated
```javascript
// babel.config.js
module.exports = {
  plugins: [
    'react-native-reanimated/plugin',
  ],
};
```

### Performance Optimizations

#### 1. Image Optimization
```typescript
// Lazy load with blur hash
<CachedImage
  uri={photo}
  blurhash={user.photoBlurhashes[0]}
  style={styles.image}
/>
```

#### 2. List Optimization
```typescript
// Use FlashList for better performance
import { FlashList } from "@shopify/flash-list";

<FlashList
  data={matches}
  renderItem={renderMatch}
  estimatedItemSize={200}
  recycleItems={true}
/>
```

### State Management Updates

#### 1. Zustand Store Enhancements
```typescript
// New UI state store
export const useUIStore = create((set) => ({
  hasSeenOnboarding: false,
  undoHistory: [],
  activeFilters: {},
  animations: {
    reducedMotion: false,
    hapticEnabled: true,
  },
}));
```

## 📊 Testing Strategy

### 1. Component Testing
```typescript
describe('DiscoveryScreen', () => {
  it('should show undo button after swipe', async () => {
    const { getByTestId } = render(<DiscoveryScreen />);
    
    // Simulate swipe
    fireEvent(getByTestId('swipe-card'), 'swipeRight');
    
    // Check undo button appears
    await waitFor(() => {
      expect(getByTestId('undo-button')).toBeTruthy();
    });
  });
});
```

### 2. Animation Testing
- Test gesture handlers
- Verify animation completion
- Check performance metrics

### 3. A/B Testing
```typescript
// Test new features with feature flags
const showNewDiscovery = useABTest('discovery_redesign');

if (showNewDiscovery === 'enabled') {
  return <EnhancedDiscoveryScreen />;
}
```

## 📈 Success Metrics

### Week 1-2 Targets
- Undo usage: 15% of users
- Super like usage: 5% increase
- Loading time perception: 20% improvement
- Haptic feedback satisfaction: 85%

### Week 3-4 Targets
- Profile completion: 10% increase
- Pepper engagement: 25% increase
- Match interaction: 15% increase

### Week 5-6 Targets
- Voice message adoption: 20%
- Filter usage: 30% of searches
- Smart suggestion CTR: 25%

## 🚦 Launch Strategy

### Beta Testing
1. Internal team testing (1 week)
2. Beta users (10% rollout)
3. Gradual rollout (25%, 50%, 100%)

### Feature Flags
```typescript
const features = {
  undo: { enabled: true, rollout: 100 },
  voiceMessages: { enabled: true, rollout: 50 },
  spinWheel: { enabled: true, rollout: 25 },
  aiSuggestions: { enabled: false, rollout: 0 },
};
```

### Monitoring
- Crashlytics for stability
- Analytics for engagement
- Performance monitoring
- User feedback collection

## 🎯 Next Steps

### Immediate Actions (This Week)
1. Set up animation libraries
2. Create haptic service
3. Implement undo functionality
4. Add skeleton loaders
5. Deploy to beta testers

### Follow-up Actions
1. Gather user feedback
2. Iterate on animations
3. Optimize performance
4. Plan next sprint features
5. Update documentation

## 📚 Resources

### Design Assets
- Lottie animations: [LottieFiles](https://lottiefiles.com)
- Icons: [Expo Icons Directory](https://icons.expo.fyi)
- UI Inspiration: [Dribbble Dating Apps](https://dribbble.com/tags/dating_app)

### Libraries
- [React Native Reanimated](https://docs.swmansion.com/react-native-reanimated/)
- [React Native Gesture Handler](https://docs.swmansion.com/react-native-gesture-handler/)
- [Lottie React Native](https://github.com/lottie-react-native/lottie-react-native)
- [React Native Skia](https://shopify.github.io/react-native-skia/)

### Performance Tools
- [Flipper](https://fbflipper.com/)
- [React DevTools](https://react-native.dev/docs/debugging)
- [Why Did You Render](https://github.com/welldone-software/why-did-you-render)