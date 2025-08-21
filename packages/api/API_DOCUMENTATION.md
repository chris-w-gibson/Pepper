# Pepper API Documentation

## Overview

The Pepper API is a RESTful service built with Fastify that powers the Pepper dating app. It provides endpoints for user authentication, profile management, matching, messaging, gamification features, and premium subscriptions.

## Base URL

```
https://api.pepper.app/api/v1
```

## Authentication

Most endpoints require authentication via JWT tokens. Include the token in the Authorization header:

```
Authorization: Bearer <jwt_token>
```

## Core Features

### 1. Authentication & Onboarding

#### Send OTP
```http
POST /auth/send-otp
Content-Type: application/json

{
  "channel": "sms|email",
  "recipient": "+1234567890|user@example.com"
}
```

#### Verify OTP
```http
POST /auth/verify-otp
Content-Type: application/json

{
  "channel": "sms|email",
  "recipient": "+1234567890|user@example.com",
  "code": "123456"
}

Response:
{
  "token": "jwt_token",
  "isNewUser": boolean,
  "user": { ... }
}
```

#### Complete Registration
```http
POST /auth/register
Authorization: Bearer <jwt_token>
Content-Type: application/json

{
  "username": "unique_username",
  "dateOfBirth": "1995-01-01"
}
```

### 2. Dating Intent & Quiz

#### Get Quiz Questions
```http
GET /quiz/questions

Response:
{
  "questions": [
    {
      "id": "q1",
      "text": "How do you prefer to spend your weekends?",
      "options": [...]
    }
  ]
}
```

#### Submit Quiz Answers
```http
POST /quiz/submit
Authorization: Bearer <jwt_token>
Content-Type: application/json

{
  "answers": {
    "q1": "option_a",
    "q2": "option_b"
  }
}

Response:
{
  "datingType": "Active|Sincere|Fun|Chill",
  "scores": { ... }
}
```

### 3. Profile Management

#### Get Profile
```http
GET /profile/:userId
Authorization: Bearer <jwt_token>

Response:
{
  "id": "user_id",
  "username": "username",
  "bio": "Profile bio",
  "photos": [...],
  "datingType": "Active",
  "badges": [...],
  "pepperBalance": 10,
  "completeness": 85
}
```

#### Update Profile
```http
PUT /profile
Authorization: Bearer <jwt_token>
Content-Type: application/json

{
  "bio": "Updated bio",
  "interests": ["hiking", "cooking"],
  "socialLinks": {
    "instagram": "@username"
  }
}
```

### 4. Photo Management

#### Get Presigned Upload URL
```http
POST /photos/upload/presigned
Authorization: Bearer <jwt_token>
Content-Type: application/json

{
  "photoSlot": 1
}

Response:
{
  "uploadUrl": "https://s3.amazonaws.com/...",
  "photoId": "photo_id",
  "expiresAt": "2024-01-01T00:00:00Z"
}
```

#### Process Uploaded Photo
```http
POST /photos/upload/process
Authorization: Bearer <jwt_token>
Content-Type: application/json

{
  "photoId": "photo_id"
}
```

### 5. Discovery & Matching

#### Get Discovery Feed
```http
GET /discovery?page=1&limit=20
Authorization: Bearer <jwt_token>

Response:
{
  "profiles": [...],
  "hasMore": boolean,
  "nextPage": 2
}
```

#### Follow User
```http
POST /follows/:userId
Authorization: Bearer <jwt_token>

Response:
{
  "isMatch": boolean,
  "matchId": "match_id" // if mutual follow
}
```

#### Unfollow User
```http
DELETE /follows/:userId
Authorization: Bearer <jwt_token>
```

### 6. Discovery Filters

#### Get Current Filters
```http
GET /features
Authorization: Bearer <jwt_token>

Response:
{
  "filters": {
    "distanceKm": 50,
    "minAge": 21,
    "maxAge": 35,
    "datingTypes": ["Active", "Fun"]
  },
  "limits": {
    "maxDistance": 50, // 200 for Pepper+
    "canFilterVerified": false
  }
}
```

#### Update Filters
```http
PUT /features
Authorization: Bearer <jwt_token>
Content-Type: application/json

{
  "distanceKm": 25,
  "minAge": 25,
  "maxAge": 30,
  "datingTypes": ["Sincere"],
  "isVerifiedOnly": true // Pepper+ only
}
```

### 7. Messaging

#### Send Message
```http
POST /messages
Authorization: Bearer <jwt_token>
Content-Type: application/json

{
  "conversationId": "conversation_id",
  "content": "Hello!",
  "replyToId": "message_id" // optional
}
```

#### Send Spice Up Message
```http
POST /messages/spice-up
Authorization: Bearer <jwt_token>
Content-Type: application/json

{
  "recipientId": "user_id",
  "content": "Would love to connect!"
}
```

#### Get Conversation
```http
GET /messages/conversation/:conversationId?page=1&limit=50
Authorization: Bearer <jwt_token>
```

### 8. Pepper Economy

#### Get Pepper Balance
```http
GET /pepper-wallet
Authorization: Bearer <jwt_token>

Response:
{
  "balance": 15,
  "recentTransactions": [...],
  "pendingRefunds": 2
}
```

#### Get Daily Tasks
```http
GET /tasks/daily
Authorization: Bearer <jwt_token>

Response:
{
  "tasks": [
    {
      "id": "task_1",
      "type": "login",
      "description": "Daily login",
      "completed": true
    }
  ],
  "progress": {
    "completed": 5,
    "required": 15
  }
}
```

#### Complete Task
```http
POST /tasks/complete
Authorization: Bearer <jwt_token>
Content-Type: application/json

{
  "taskId": "task_1"
}
```

### 9. Reviews & Badges

#### Submit Review
```http
POST /reviews
Authorization: Bearer <jwt_token>
Content-Type: application/json

{
  "matchId": "match_id",
  "rating": 5,
  "comment": "Great conversation!",
  "wasInPerson": true,
  "badges": ["Great Conversationalist"]
}
```

#### Get User Badges
```http
GET /badges/user/:userId
Authorization: Bearer <jwt_token>

Response:
{
  "badges": [
    {
      "id": "badge_id",
      "name": "Verified Dater",
      "description": "Verified identity",
      "awardedAt": "2024-01-01T00:00:00Z"
    }
  ]
}
```

### 10. Pepper+ Subscription

#### Check Feature Access
```http
POST /features/check
Authorization: Bearer <jwt_token>
Content-Type: application/json

{
  "feature": "PHOTO_SLOTS"
}

Response:
{
  "hasAccess": true,
  "currentUsage": 4,
  "limit": 6,
  "upgradeRequired": false
}
```

#### Purchase Pepper+
```http
POST /purchases/validate
Authorization: Bearer <jwt_token>
Content-Type: application/json

{
  "platform": "apple|google",
  "receipt": "base64_receipt_data",
  "productId": "com.pepper.plus.annual"
}
```

#### Cancel Subscription
```http
POST /subscription/cancel
Authorization: Bearer <jwt_token>
Content-Type: application/json

{
  "reason": "Too expensive"
}
```

#### Get Win-Back Offer
```http
GET /subscription/win-back-offer
Authorization: Bearer <jwt_token>

Response:
{
  "hasOffer": true,
  "offer": {
    "discountPercentage": 30,
    "discountedPrice": 62.99,
    "offerExpiresAt": "2024-02-01T00:00:00Z",
    "message": "Welcome back! Get 30% off Pepper+ Annual plan"
  }
}
```

### 11. Trust & Safety

#### Verify ID
```http
POST /verification/id
Authorization: Bearer <jwt_token>
Content-Type: multipart/form-data

{
  "documentType": "drivers_license",
  "frontImage": <file>,
  "backImage": <file>,
  "selfie": <file>
}
```

#### Report User
```http
POST /moderation/report
Authorization: Bearer <jwt_token>
Content-Type: application/json

{
  "reportedUserId": "user_id",
  "reportType": "harassment|fake_profile|inappropriate_content",
  "description": "Details...",
  "evidenceMessageIds": ["msg_1", "msg_2"]
}
```

#### Block User
```http
POST /blocks/:userId
Authorization: Bearer <jwt_token>
```

### 12. Social Features

#### Generate QR Code
```http
GET /qr/profile
Authorization: Bearer <jwt_token>

Response:
{
  "qrCodeUrl": "https://cdn.pepper.app/qr/...",
  "deepLink": "pepper://user/username"
}
```

#### Get Share Content
```http
POST /share/profile
Authorization: Bearer <jwt_token>
Content-Type: application/json

{
  "platform": "instagram_story|tiktok|twitter"
}

Response:
{
  "shareUrl": "https://pepper.app/u/username?ref=...",
  "content": {
    "image": "https://cdn.pepper.app/share/...",
    "caption": "Find me on Pepper! 🌶️"
  }
}
```

### 13. Push Notifications

#### Register Device Token
```http
POST /notifications/register
Authorization: Bearer <jwt_token>
Content-Type: application/json

{
  "token": "ExponentPushToken[...]",
  "deviceId": "device_uuid",
  "platform": "ios|android"
}
```

### 14. Geolocation

#### Update Location
```http
POST /geolocation/update
Authorization: Bearer <jwt_token>
Content-Type: application/json

{
  "latitude": 37.7749,
  "longitude": -122.4194,
  "accuracy": 10
}
```

#### Check Proximity
```http
GET /geolocation/proximity/:userId
Authorization: Bearer <jwt_token>

Response:
{
  "isNearby": boolean,
  "approximateDistance": "within_5km|within_25km|far_away"
}
```

## WebSocket Events

Connect to WebSocket for real-time updates:

```
ws://api.pepper.app/ws?token=<jwt_token>
```

### Events

#### Incoming Message
```json
{
  "type": "new_message",
  "data": {
    "message": { ... },
    "conversationId": "conversation_id"
  }
}
```

#### Match Created
```json
{
  "type": "match_created",
  "data": {
    "matchId": "match_id",
    "matchedUser": { ... }
  }
}
```

#### Typing Indicator
```json
{
  "type": "typing",
  "data": {
    "conversationId": "conversation_id",
    "userId": "user_id",
    "isTyping": boolean
  }
}
```

## Rate Limiting

API endpoints are rate-limited to prevent abuse:

- General API: 100 requests/minute
- Authentication: 5 attempts/15 minutes
- Messages: 30/minute
- Profile updates: 10/hour
- Task completion: 2/hour for same task
- Spice messages: 3/day

Rate limit headers:
```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 2024-01-01T00:00:00Z
```

## Error Responses

Standard error format:
```json
{
  "error": "Error message",
  "code": "ERROR_CODE",
  "details": { ... }
}
```

Common error codes:
- `UNAUTHORIZED` - Invalid or missing authentication
- `FORBIDDEN` - Insufficient permissions
- `NOT_FOUND` - Resource not found
- `VALIDATION_ERROR` - Invalid request data
- `RATE_LIMIT_EXCEEDED` - Too many requests
- `PEPPER_PLUS_REQUIRED` - Premium feature
- `INSUFFICIENT_PEPPERS` - Not enough peppers

## Testing

Use the following test credentials in development:
- Phone: +1555123456
- OTP: 123456 (always valid in dev)

## SDK Usage

### JavaScript/TypeScript
```typescript
import { PepperAPI } from '@pepper/sdk';

const api = new PepperAPI({
  baseURL: 'https://api.pepper.app',
  token: 'jwt_token'
});

// Get user profile
const profile = await api.profiles.get('user_id');

// Send message
const message = await api.messages.send({
  conversationId: 'conv_id',
  content: 'Hello!'
});
```

### React Native
```typescript
import { PepperProvider, usePepper } from '@pepper/react-native';

function App() {
  return (
    <PepperProvider token={token}>
      <MyApp />
    </PepperProvider>
  );
}

function ProfileScreen() {
  const { user, updateProfile } = usePepper();
  
  // Use the API
}
```