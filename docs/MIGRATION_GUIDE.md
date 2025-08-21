# Pepper API Migration Guide

## Database Setup

### Prerequisites

- PostgreSQL 14+
- Redis 6+
- Node.js 18+

### Running Migrations

1. **Clone the repository**
```bash
git clone https://github.com/pepper-dating/api.git
cd pepper/packages/api
```

2. **Install dependencies**
```bash
npm install
```

3. **Set up environment variables**
```bash
cp .env.example .env
```

Edit `.env` with your configuration:
```env
# Database
DB_HOST=localhost
DB_PORT=5432
DB_NAME=pepper
DB_USER=postgres
DB_PASSWORD=your_password

# Redis
REDIS_URL=redis://localhost:6379

# JWT
JWT_SECRET=your_secret_key_min_32_chars
JWT_REFRESH_SECRET=your_refresh_secret_min_32_chars

# Twilio (for SMS)
TWILIO_ACCOUNT_SID=your_account_sid
TWILIO_AUTH_TOKEN=your_auth_token
TWILIO_FROM_NUMBER=+1234567890

# Expo Push Notifications
EXPO_ACCESS_TOKEN=your_expo_token

# Mixpanel Analytics
MIXPANEL_TOKEN=your_mixpanel_token

# API Configuration
API_PORT=3000
API_HOST=0.0.0.0
CORS_ORIGIN=http://localhost:3001,http://localhost:19006
```

4. **Run database migrations**
```bash
# Create database
createdb pepper

# Run migrations in order
psql -U postgres -d pepper -f migrations/001_initial_schema.sql
psql -U postgres -d pepper -f migrations/002_follows_and_matches.sql
psql -U postgres -d pepper -f migrations/003_messaging_and_spice.sql
psql -U postgres -d pepper -f migrations/004_share_tracking_and_referrals.sql
psql -U postgres -d pepper -f migrations/005_discovery_filters.sql
psql -U postgres -d pepper -f migrations/006_feature_flags.sql
psql -U postgres -d pepper -f migrations/007_pepper_transactions.sql
psql -U postgres -d pepper -f migrations/015_add_push_tokens.sql
psql -U postgres -d pepper -f migrations/016_add_performance_indexes.sql
```

### Database Schema Overview

#### Core Tables

- `users` - User accounts and authentication
- `profiles` - User profile information
- `follows` - Follow relationships
- `matches` - Mutual follows
- `conversations` - Chat conversations
- `messages` - Chat messages
- `spice_messages` - Premium messages

#### Economy Tables

- `pepper_transactions` - Pepper currency ledger
- `pepper_plus_subscriptions` - Premium subscriptions
- `daily_tasks` - Task definitions
- `task_completions` - User task progress

#### Discovery Tables

- `discovery_filters` - Saved filter preferences
- `feature_flags` - A/B test configurations
- `profile_views` - View tracking

#### Social Tables

- `reviews` - User reviews
- `badges` - Badge definitions
- `user_badges` - Awarded badges
- `user_blocks` - Blocked users

## API Migration Steps

### 1. Authentication Migration

If migrating from another auth system:

```javascript
// Old system
const migrateUser = async (oldUserId, phoneNumber) => {
  // 1. Create user in Pepper
  const { data } = await api.post('/admin/users/migrate', {
    oldId: oldUserId,
    phone: phoneNumber,
    // Include any profile data
  });
  
  // 2. Migrate related data
  await migrateUserProfile(oldUserId, data.userId);
  await migrateUserMatches(oldUserId, data.userId);
  
  return data.userId;
};
```

### 2. Profile Data Migration

Map existing profile fields:

```sql
-- Example migration script
INSERT INTO profiles (
  user_id,
  bio,
  photo_urls,
  interests,
  location_lat,
  location_lng
)
SELECT 
  new_user_id,
  bio_text,
  ARRAY[photo1, photo2, photo3],
  string_to_array(interests, ','),
  latitude,
  longitude
FROM old_profiles;
```

### 3. Implementing Dating Types

If your system doesn't have dating types:

```javascript
// Analyze user behavior to assign types
const assignDatingType = async (userId) => {
  const behavior = await analyzeUserBehavior(userId);
  
  let datingType = 'Undeclared';
  
  if (behavior.messageFrequency > 10 && behavior.responseTime < 3600) {
    datingType = 'Active';
  } else if (behavior.conversationLength > 7 && behavior.profileCompleteness > 80) {
    datingType = 'Sincere';
  } else if (behavior.emojiUsage > 0.3 && behavior.photoCount > 5) {
    datingType = 'Fun';
  } else if (behavior.loginFrequency < 3) {
    datingType = 'Chill';
  }
  
  await api.put(`/admin/users/${userId}/dating-type`, { datingType });
};
```

### 4. Pepper Economy Bootstrap

Initialize user balances:

```sql
-- Give existing users a starting balance
INSERT INTO pepper_transactions (user_id, type, amount, category, description, balance_after)
SELECT 
  id,
  'credit',
  10,
  'migration_bonus',
  'Welcome to Pepper!',
  10
FROM users
WHERE created_at < '2025-07-27';

-- Update user balances
UPDATE users 
SET pepper_balance = 10 
WHERE created_at < '2025-07-27';
```

### 5. WebSocket Migration

Replace existing real-time system:

```javascript
// Old: Socket.io
socket.on('new_message', (data) => {
  // Handle message
});

// New: Native WebSocket
const ws = new WebSocket(`wss://api.pepper.app/ws?token=${token}`);
ws.onmessage = (event) => {
  const { type, data } = JSON.parse(event.data);
  if (type === 'new_message') {
    // Handle message
  }
};
```

## Testing Your Migration

### 1. Data Integrity Tests

```sql
-- Check user counts match
SELECT COUNT(*) FROM old_users;
SELECT COUNT(*) FROM users;

-- Verify relationships preserved
SELECT COUNT(*) FROM old_matches;
SELECT COUNT(*) FROM matches;

-- Check message history
SELECT COUNT(*) FROM old_messages;
SELECT COUNT(*) FROM messages;
```

### 2. API Integration Tests

```javascript
// Test suite for migration verification
describe('Migration Tests', () => {
  test('User authentication works', async () => {
    const user = await authenticateUser(testPhoneNumber);
    expect(user.id).toBeDefined();
  });
  
  test('Profile data migrated correctly', async () => {
    const profile = await api.get('/profile/me');
    expect(profile.data.bio).toBe(originalBio);
    expect(profile.data.photoUrls).toHaveLength(3);
  });
  
  test('Matches preserved', async () => {
    const matches = await api.get('/matches');
    expect(matches.data).toHaveLength(expectedMatchCount);
  });
  
  test('Message history intact', async () => {
    const messages = await api.get(`/messages/conversations/${convId}/messages`);
    expect(messages.data).toHaveLength(expectedMessageCount);
  });
});
```

### 3. Performance Benchmarks

Ensure migrations don't degrade performance:

```javascript
// Benchmark discovery feed
const benchmarkDiscovery = async () => {
  const times = [];
  
  for (let i = 0; i < 100; i++) {
    const start = Date.now();
    await api.post('/discovery/feed', { radiusKm: 50 });
    times.push(Date.now() - start);
  }
  
  const avg = times.reduce((a, b) => a + b) / times.length;
  console.log(`Average discovery time: ${avg}ms`);
  
  // Should be < 200ms
  expect(avg).toBeLessThan(200);
};
```

## Rollback Plan

Always prepare for rollback:

### 1. Database Backup

```bash
# Before migration
pg_dump -U postgres pepper > pepper_backup_$(date +%Y%m%d).sql

# To rollback
psql -U postgres -c "DROP DATABASE pepper"
psql -U postgres -c "CREATE DATABASE pepper"
psql -U postgres pepper < pepper_backup_20250727.sql
```

### 2. Feature Flags

Use feature flags for gradual rollout:

```javascript
// Check if user should use new system
const useNewAPI = await featureFlag.isEnabled('new_api_migration', userId);

if (useNewAPI) {
  return newAPIClient.getProfile();
} else {
  return legacyAPIClient.getProfile();
}
```

### 3. Dual Write Period

Write to both systems during migration:

```javascript
const updateProfile = async (userId, data) => {
  // Update new system
  await newAPI.updateProfile(userId, data);
  
  // Also update old system
  try {
    await legacyAPI.updateProfile(userId, data);
  } catch (error) {
    // Log but don't fail
    console.error('Legacy update failed:', error);
  }
};
```

## Common Issues

### 1. Phone Number Format

Ensure consistent formatting:

```javascript
const normalizePhone = (phone) => {
  // Remove all non-digits
  const digits = phone.replace(/\D/g, '');
  
  // Add country code if missing
  if (digits.length === 10) {
    return `+1${digits}`;
  }
  
  return `+${digits}`;
};
```

### 2. Dating Type Assignment

Handle users without quiz results:

```sql
-- Set default for existing users
UPDATE users 
SET dating_type = 'Undeclared' 
WHERE dating_type IS NULL;

-- Prompt for quiz on next login
INSERT INTO user_flags (user_id, flag_name, flag_value)
SELECT id, 'needs_quiz', true
FROM users
WHERE dating_type = 'Undeclared';
```

### 3. Location Data

Migrate location with validation:

```javascript
const migrateLocation = async (userId, oldLocation) => {
  // Validate coordinates
  if (Math.abs(oldLocation.lat) > 90 || Math.abs(oldLocation.lng) > 180) {
    console.error(`Invalid location for user ${userId}`);
    return;
  }
  
  // Update with GPS endpoint
  await api.post('/geolocation/update', {
    latitude: oldLocation.lat,
    longitude: oldLocation.lng,
    accuracy: oldLocation.accuracy || 100,
    source: 'migration'
  });
};
```

## Support Resources

- **Documentation**: https://docs.pepper.app
- **API Status**: https://status.pepper.app
- **Migration Support**: migration@pepper.app
- **Emergency Hotline**: +1-800-PEPPER-1

## Checklist

- [ ] Database backed up
- [ ] Environment variables configured
- [ ] Migrations run successfully
- [ ] Test users created
- [ ] API endpoints tested
- [ ] WebSocket connection verified
- [ ] Push notifications working
- [ ] Performance benchmarks passed
- [ ] Rollback plan documented
- [ ] Team trained on new API