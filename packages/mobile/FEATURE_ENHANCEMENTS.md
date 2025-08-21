# Pepper Mobile App - Feature Enhancement Guide

## 📱 Current Feature Implementation Status

### 1. Discovery/Swipe Feature

#### ✅ What's Working
- Basic swipe mechanics (left/right)
- Card stack visualization
- LIKE/NOPE indicators
- Profile data display (photo, name, age, bio)
- Dating type badges
- Verification checkmarks
- Auto-load more profiles
- Pull to refresh when empty

#### 🚧 What's Missing
- **Undo functionality** - Can't reverse accidental swipes
- **Super Like implementation** - Button exists but doesn't work
- **Profile preview** - Can't see full profile before swiping
- **Filters** - No way to filter by age, distance, interests
- **Smart stack** - No preview of upcoming profiles
- **Rewind limit** - No daily limit on undo actions

#### 🎯 Enhancement Priorities
```typescript
// 1. Add Undo Stack (HIGH PRIORITY)
const [swipeHistory, setSwipeHistory] = useState<SwipeAction[]>([]);
const MAX_UNDO_HISTORY = 5;

// 2. Implement Super Like
const handleSuperLike = async () => {
  haptic.success();
  // Show animation
  // Check daily limit
  // Send to API
};

// 3. Profile Preview Modal
const [previewProfile, setPreviewProfile] = useState(null);
<Modal visible={!!previewProfile}>
  <FullProfileView profile={previewProfile} />
</Modal>

// 4. Filter Pills
<ScrollView horizontal style={styles.filterContainer}>
  <FilterPill label="18-25" active={filters.age} />
  <FilterPill label="< 5km" active={filters.distance} />
  <FilterPill label="Active" active={filters.datingType} />
</ScrollView>
```

### 2. Matches Feature

#### ✅ What's Working
- Grid layout of matches
- Online status (5-minute threshold)
- Unread message badges
- Last active time
- Navigation to chat

#### 🚧 What's Missing
- **Match categories** - No grouping (new, active, inactive)
- **Search** - Can't search matches by name
- **Sort options** - No way to sort by activity, date, etc.
- **Unmatch** - No way to remove matches
- **Match insights** - No compatibility info
- **Bulk actions** - Can't manage multiple matches

#### 🎯 Enhancement Priorities
```typescript
// 1. Categorized Matches
const categorizedMatches = {
  new: matches.filter(m => isNew(m.createdAt)),
  active: matches.filter(m => hasRecentMessages(m)),
  inactive: matches.filter(m => !hasRecentMessages(m))
};

// 2. Search Bar
<SearchBar 
  placeholder="Search matches..."
  onSearch={setSearchQuery}
/>

// 3. Match Actions Menu
<ActionSheet>
  <ActionItem icon="chat" label="Message" />
  <ActionItem icon="star" label="Add to Favorites" />
  <ActionItem icon="trash" label="Unmatch" danger />
</ActionSheet>
```

### 3. Messaging Feature

#### ✅ What's Working
- Real-time messaging
- Typing indicators
- Read receipts
- Spice messages (1 pepper)
- Smart timestamps
- WebSocket integration

#### 🚧 What's Missing
- **Message reactions** - Structure exists but no UI
- **Voice messages** - No audio recording
- **Photo/video sharing** - No media messages
- **GIF picker** - No fun content
- **Reply to message** - Can't reference specific messages
- **Delete messages** - No way to remove sent messages
- **Message search** - Can't find old messages

#### 🎯 Enhancement Priorities
```typescript
// 1. Message Reactions (HIGH PRIORITY)
const MessageReactions = ({ message }) => (
  <View style={styles.reactions}>
    <TouchableOpacity onLongPress={() => showReactionPicker(message.id)}>
      <Text>{message.content}</Text>
    </TouchableOpacity>
    {message.reactions?.map(r => (
      <ReactionBubble emoji={r.emoji} count={r.count} />
    ))}
  </View>
);

// 2. Voice Messages
const VoiceRecorder = () => {
  const [isRecording, setIsRecording] = useState(false);
  const [duration, setDuration] = useState(0);
  
  return (
    <TouchableOpacity 
      onPressIn={startRecording}
      onPressOut={stopRecording}
    >
      <Ionicons name="mic" />
      {isRecording && <RecordingWaveform />}
    </TouchableOpacity>
  );
};

// 3. Media Picker
<ActionSheet>
  <ActionItem icon="camera" onPress={takePhoto} />
  <ActionItem icon="image" onPress={pickFromGallery} />
  <ActionItem icon="gif" onPress={openGifPicker} />
</ActionSheet>
```

### 4. Profile Management

#### ✅ What's Working
- View/edit profile info
- Photo upload (6 slots)
- Interest selection (10 max)
- Bio editing (300 chars)
- Dating type selection
- Profile stats display
- Badge showcase

#### 🚧 What's Missing
- **Video bio** - Structure exists but not implemented
- **Social links** - Can't add Instagram/Spotify
- **Profile preview** - Can't see how others view you
- **Photo verification** - No way to verify photos
- **Personality traits** - No detailed preferences
- **Prompts** - No conversation starters

#### 🎯 Enhancement Priorities
```typescript
// 1. Video Bio Recording
const VideoBioRecorder = () => {
  const [isRecording, setIsRecording] = useState(false);
  const maxDuration = user.isPepperPlus ? 60 : 15;
  
  return (
    <Camera
      type={CameraType.front}
      onRecordingStart={() => setIsRecording(true)}
      maxDuration={maxDuration}
    />
  );
};

// 2. Social Links Integration
const SocialLinks = () => (
  <View>
    <SocialLinkInput 
      platform="instagram"
      value={profile.socialLinks?.instagram}
      onConnect={connectInstagram}
    />
    <SocialLinkInput 
      platform="spotify"
      value={profile.socialLinks?.spotify}
      onConnect={connectSpotify}
    />
  </View>
);

// 3. Profile Preview Mode
<Button 
  title="Preview Profile"
  onPress={() => navigation.navigate('ProfilePreview', { 
    mode: 'discovery' 
  })}
/>
```

### 5. Pepper Economy

#### ✅ What's Working
- Balance display
- Daily tasks (3/day)
- Transaction history
- Progress tracking
- Streak counter
- Task completion

#### 🚧 What's Missing
- **Visual jar animation** - No filling animation
- **Spin wheel** - No daily bonus game
- **Pepper shop** - Can't buy peppers
- **Leaderboards** - No competitive element
- **Achievements** - Limited badge system
- **Detailed analytics** - No spending insights

#### 🎯 Enhancement Priorities
```typescript
// 1. Animated Pepper Jar
const PepperJar = ({ balance, capacity = 1000 }) => {
  const fillPercentage = (balance / capacity) * 100;
  const animatedHeight = useAnimatedValue(fillPercentage);
  
  return (
    <View style={styles.jar}>
      <AnimatedFill height={animatedHeight} />
      <PepperParticles count={balance} />
    </View>
  );
};

// 2. Daily Spin Wheel
const SpinWheel = () => {
  const prizes = [5, 10, 25, 50, 100, 500];
  const [spinning, setSpinning] = useState(false);
  
  const spin = () => {
    haptic.medium();
    setSpinning(true);
    // Animate wheel
    // Select prize
    // Award peppers
  };
};

// 3. Pepper Analytics
<PepperInsights>
  <Chart type="spending" data={last30Days} />
  <TopCategories />
  <SavingsTips />
</PepperInsights>
```

### 6. Settings & Preferences

#### ✅ What's Working
- Basic toggles (notifications, location)
- Dark mode switch
- Account management
- Logout functionality

#### 🚧 What's Missing
- **Privacy controls** - Limited privacy options
- **Blocked users list** - Can't manage blocks
- **Notification preferences** - No granular controls
- **Data export** - Can't download your data
- **Language selection** - English only
- **Advanced filters** - No saved preferences

#### 🎯 Enhancement Priorities
```typescript
// 1. Privacy Dashboard
const PrivacySettings = () => (
  <ScrollView>
    <ToggleItem 
      label="Show online status"
      value={privacy.showOnline}
    />
    <ToggleItem 
      label="Show last seen"
      value={privacy.showLastSeen}
    />
    <ToggleItem 
      label="Read receipts"
      value={privacy.readReceipts}
    />
  </ScrollView>
);

// 2. Blocked Users Management
const BlockedUsers = () => {
  const { data: blocked } = useQuery(['blocked-users']);
  
  return (
    <FlatList
      data={blocked}
      renderItem={({ item }) => (
        <BlockedUserItem 
          user={item}
          onUnblock={() => unblockUser(item.id)}
        />
      )}
    />
  );
};
```

## 🚀 Implementation Roadmap

### Phase 1: Core Enhancements (Week 1-2)
1. ✨ Undo functionality for Discovery
2. 💬 Message reactions
3. 🔍 Match search & categories
4. 🎯 Working Super Like
5. 📊 Basic analytics

### Phase 2: Rich Media (Week 3-4)
1. 🎤 Voice messages
2. 📸 Photo sharing in chat
3. 🎥 Video bio recording
4. 🎭 GIF picker
5. 🔗 Social media links

### Phase 3: Gamification (Week 5-6)
1. 🏺 Animated pepper jar
2. 🎰 Daily spin wheel
3. 🏆 Leaderboards
4. 🎮 Mini-games
5. 📈 Pepper insights

### Phase 4: Advanced Features (Week 7-8)
1. 🤖 AI conversation starters
2. 🔍 Advanced filtering
3. 📍 Map view for matches
4. 🎥 Video chat
5. 👥 Group events

## 📊 Success Metrics

### User Engagement
- **Undo Usage**: 20% of users daily
- **Voice Messages**: 30% adoption
- **Super Likes**: 10% increase in matches
- **Spin Wheel**: 50% daily participation

### Technical Performance
- **Message Delivery**: <500ms
- **Voice Recording**: 60fps
- **Animation FPS**: 60fps
- **Memory Usage**: <250MB

### Business Impact
- **Pepper+ Conversion**: +2% with new features
- **Retention**: +15% D7 retention
- **Session Length**: +25% average
- **Revenue**: +30% from pepper purchases

## 🛠️ Technical Requirements

### Libraries Needed
```json
{
  "react-native-reanimated": "^3.0.0",
  "react-native-gesture-handler": "^2.0.0",
  "react-native-audio-recorder-player": "^3.0.0",
  "react-native-gifted-chat": "^2.0.0",
  "react-native-image-crop-picker": "^0.40.0",
  "lottie-react-native": "^6.0.0",
  "@shopify/flash-list": "^1.6.0"
}
```

### Performance Optimizations
1. **Lazy Loading**: Components load on demand
2. **Image Caching**: Enhanced caching strategy
3. **List Virtualization**: FlashList for better performance
4. **Memoization**: Prevent unnecessary re-renders
5. **Code Splitting**: Reduce initial bundle size

## 🎨 Design Considerations

### Animations
- Spring physics for natural movement
- Haptic feedback for all interactions
- Skeleton screens while loading
- Micro-interactions for delight

### Accessibility
- VoiceOver support for all features
- High contrast mode
- Reduced motion options
- Clear touch targets (44x44 minimum)

### Dark Mode
- All new features support dark mode
- Proper contrast ratios
- Themed components
- Smooth transitions

---

**Ready to implement?** Start with Phase 1 core enhancements for maximum impact!