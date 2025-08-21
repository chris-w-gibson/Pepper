# Pepper API Feature Documentation

## Table of Contents

1. [Dating Type System](#dating-type-system)
2. [Pepper Economy](#pepper-economy)
3. [Discovery Algorithm](#discovery-algorithm)
4. [Geolocation & Geo-Match](#geolocation--geo-match)
5. [Spice Messages](#spice-messages)
6. [Review & Badge System](#review--badge-system)
7. [Anti-Spam & Rate Limiting](#anti-spam--rate-limiting)
8. [Push Notifications](#push-notifications)

## Dating Type System

The Pepper dating type system categorizes users into four personality types based on their dating preferences and behaviors.

### Dating Types

| Type | Emoji | Color | Description |
|------|-------|-------|-------------|
| **Active** | 🔥 | #FF6B6B | Passionate, adventurous, seeks excitement |
| **Sincere** | 💝 | #4ECDC4 | Genuine connections, meaningful relationships |
| **Fun** | 🎉 | #FFE66D | Lighthearted, social, enjoys good times |
| **Chill** | 😎 | #95E1D3 | Relaxed, no pressure, go with the flow |

### Quiz API

The dating type is determined through a personality quiz:

```http
GET /api/v1/quiz
```

Returns quiz questions with weighted scoring:

```json
{
  "questions": [
    {
      "id": "ideal_date",
      "question": "What's your ideal first date?",
      "options": [
        {
          "id": "adventure",
          "text": "Rock climbing followed by cocktails",
          "weights": {
            "Active": 1.0,
            "Fun": 0.6,
            "Sincere": 0.2,
            "Chill": 0.1
          }
        }
      ]
    }
  ]
}
```

### Matching Algorithm

Users are shown profiles with compatible dating types:
- **Active** matches well with Active and Fun
- **Sincere** matches well with Sincere and Chill
- **Fun** matches well with Fun and Active
- **Chill** matches well with Chill and Sincere

## Pepper Economy

Pepper (💎) is the in-app currency that incentivizes positive behaviors.

### Earning Pepper

| Action | Pepper Earned | Frequency Limit |
|--------|---------------|-----------------|
| Complete daily task | 1 | 3 per day |
| Receive 5-star review | 5 | Unlimited |
| Receive 4-star review | 3 | Unlimited |
| Receive 3-star review | 2 | Unlimited |
| Profile milestone (50%) | 5 | Once |
| Profile milestone (75%) | 5 | Once |
| Profile milestone (100%) | 10 | Once |
| Successful referral | 10 | Unlimited |
| First match bonus | 5 | Once |

### Spending Pepper

| Action | Pepper Cost | Description |
|--------|-------------|-------------|
| Send spice message | 3 | Message non-matched users |
| Boost profile (1 hour) | 5 | 2x visibility in discovery |
| Unlock premium filter | 10 | Access Pepper+ filters for 30 days |
| Special badge | 20-50 | Cosmetic profile badges |

### Transaction API

Track all Pepper transactions:

```http
GET /api/v1/pepper/transactions
```

Response includes transaction history:

```json
{
  "balance": 42,
  "transactions": [
    {
      "id": "txn_123",
      "type": "credit",
      "amount": 5,
      "category": "review_received",
      "description": "Received 5-star review from @username",
      "balanceAfter": 42,
      "createdAt": "2025-07-27T12:00:00Z"
    }
  ]
}
```

## Discovery Algorithm

The discovery algorithm uses weighted scoring to rank profiles.

### Ranking Factors

1. **Proximity Score (40%)**
   - Distance-based scoring
   - Closer users score higher
   - Formula: `1 - (distance / maxRadius)`

2. **Activity Score (30%)**
   - Recent activity weighted higher
   - Last seen within 24h: 100%
   - Last seen within 7d: 50%
   - Older: Decreasing score

3. **Intent Similarity (20%)**
   - Same dating type: Full weight
   - Compatible types: 50% weight
   - Incompatible: 0% weight

4. **Review Score (10%)**
   - Based on badge count
   - Normalized to 0-1 range

### A/B Testing

Discovery weights can be adjusted per user for A/B testing:

```http
GET /api/v1/admin/feature-flags/:userId
```

Returns custom weights:

```json
{
  "discoveryWeights": {
    "proximity": 0.35,
    "activity": 0.35,
    "intentSimilarity": 0.20,
    "reviewScore": 0.10
  }
}
```

### Boost Feature

Pepper+ users can boost their profile:

```http
POST /api/v1/discovery/boost
{
  "hours": 1
}
```

Boosted profiles receive:
- 2x visibility in discovery
- Priority placement
- Special "boosted" indicator

## Geolocation & Geo-Match

Advanced location features for authentic local connections.

### GPS Snapshot System

Periodic GPS updates with accuracy tracking:

```http
POST /api/v1/geolocation/update
{
  "latitude": 34.0522,
  "longitude": -118.2437,
  "accuracy": 10,
  "altitude": 71,
  "speed": 0,
  "heading": 45,
  "timestamp": "2025-07-27T12:00:00Z"
}
```

### Location Verification

Multiple verification methods:

1. **GPS Accuracy Check**
   - Requires accuracy < 50m for high confidence
   - Warns users about poor GPS signal

2. **Movement Validation**
   - Detects impossible travel (>500km in <1 hour)
   - Flags potential spoofing

3. **IP Geolocation Fallback**
   - Used when GPS unavailable
   - Lower confidence score

4. **Location History**
   - Stores last 10 GPS snapshots
   - Analyzes movement patterns

### Geo-Match Validation

```http
POST /api/v1/geolocation/validate-match
{
  "matchId": "match_123"
}
```

Validates that matched users were actually in proximity:

```json
{
  "isValid": true,
  "proximity": {
    "distance": 0.5,
    "unit": "km",
    "confidence": 0.95,
    "timestamp": "2025-07-27T12:00:00Z"
  }
}
```

## Spice Messages

Premium messaging feature for non-matched users.

### How It Works

1. **Cost**: 3 Pepper per message
2. **Expiration**: 24 hours for response
3. **Refund**: Full refund if no response
4. **Limit**: 3 per day

### Sending Spice Messages

```http
POST /api/v1/messages/spice
{
  "recipientId": "user_456",
  "content": "Noticed we both love photography! 📸"
}
```

### Spice Message Lifecycle

1. **Sent**: Pepper deducted immediately
2. **Delivered**: Push notification sent
3. **Read**: Tracked but sender not notified
4. **Responded**: Creates a match if accepted
5. **Expired**: Automatic refund after 24h

### Response Flow

```http
POST /api/v1/messages/spice/:messageId/respond
{
  "accept": true
}
```

If accepted:
- Creates mutual match
- Opens regular messaging
- No Pepper refund

If rejected or expired:
- Full Pepper refund
- Transaction recorded

## Review & Badge System

Community-driven quality through peer reviews.

### Review System

After messaging for 7+ days, users can review matches:

```http
POST /api/v1/reviews
{
  "reviewedUserId": "user_789",
  "rating": 5,
  "badges": ["Great Conversationalist", "Respectful"]
}
```

### Badge Categories

1. **Review Badges** (Community Awarded)
   - Great Conversationalist
   - Good Listener
   - Respectful
   - Genuine
   - Fun to Talk To

2. **Achievement Badges** (System Awarded)
   - Rising Star (10+ followers)
   - Popular (50+ followers)
   - Influencer (150+ followers)
   - Verified Profile
   - Pepper Champion

3. **Negative Badges** (System Assigned)
   - Slow Responder
   - Conversation Ghoster
   - One-Word Texter

### Badge Showcase

Users can display up to 5 badges:

```http
PUT /api/v1/profile/badge-showcase
{
  "badgeIds": ["badge_1", "badge_2", "badge_3"]
}
```

## Anti-Spam & Rate Limiting

Comprehensive spam prevention system.

### Rate Limits by Action

| Action | Limit | Window | Penalty |
|--------|-------|--------|---------|
| Task completion | 2 | 1 hour | 1 hour cooldown |
| Spice messages | 3 | 24 hours | None |
| Follow users | 50 | 1 hour | 15 min cooldown |
| Regular messages | 30 | 1 hour | CAPTCHA required |
| Profile views | 100 | 1 hour | None |
| OTP requests | 5 | 15 minutes | 30 min block |

### CAPTCHA System

Triggered by suspicious behavior:

```http
POST /api/v1/captcha/verify
{
  "token": "captcha_token",
  "action": "send_message"
}
```

### Bot Detection

Automatic detection of:
- Rapid-fire actions
- Identical message patterns
- Automated following
- GPS spoofing
- Multiple accounts

### Progressive Penalties

1. **Warning**: First violation
2. **CAPTCHA**: Repeated violations
3. **Cooldown**: 15-60 minute restrictions
4. **Suspension**: 24-hour account freeze
5. **Ban**: Permanent for severe violations

## Push Notifications

Real-time notifications via Expo Push Service.

### Notification Types

| Type | Default | Description |
|------|---------|-------------|
| New message | ON | Chat messages from matches |
| New match | ON | When someone matches with you |
| Spice message | ON | Premium messages received |
| Daily tasks | ON | Reminder for daily tasks |
| Pepper earned | ON | When you earn Pepper |
| Reviews received | ON | When someone reviews you |
| Profile views | OFF | When someone views your profile |
| Marketing | OFF | Promotions and updates |

### Managing Preferences

```http
PUT /api/v1/notifications/settings
{
  "messages": true,
  "matches": true,
  "spiceMessages": true,
  "tasks": false,
  "marketing": false
}
```

### Push Token Registration

```http
POST /api/v1/notifications/register
{
  "token": "ExponentPushToken[xxxxxx]",
  "platform": "ios",
  "deviceId": "device_123"
}
```

### Notification Payload

Example push notification:

```json
{
  "to": "ExponentPushToken[xxxxxx]",
  "title": "New message from Sarah",
  "body": "Hey! How was your weekend? 😊",
  "data": {
    "type": "message",
    "conversationId": "conv_123",
    "senderId": "user_456"
  },
  "badge": 1,
  "sound": "default"
}
```

### Silent Notifications

For background updates:

```json
{
  "to": "ExponentPushToken[xxxxxx]",
  "data": {
    "type": "pepper_balance_update",
    "newBalance": 45
  },
  "priority": "normal",
  "contentAvailable": true
}
```