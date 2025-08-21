# Pepper API Documentation

## Overview

The Pepper API is a RESTful API that powers the Pepper dating application. It provides endpoints for user authentication, profile management, discovery, messaging, and more.

### Base URL

```
https://api.pepper.app/api/v1
```

### Authentication

Most endpoints require authentication using JWT tokens. Include the token in the Authorization header:

```
Authorization: Bearer <token>
```

### Response Format

All responses follow a consistent format:

```json
{
  "success": true,
  "data": { ... },
  "error": null
}
```

Error responses:

```json
{
  "success": false,
  "data": null,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human readable error message"
  }
}
```

### Rate Limiting

API requests are rate-limited based on endpoint type:
- Authentication: 5 requests per minute
- General endpoints: 100 requests per minute
- Message sending: 30 messages per hour
- Task completion: 2 per hour

## Endpoints

### Authentication

#### Send OTP

Send a one-time password to a phone number for authentication.

```http
POST /auth/send-otp
```

**Request Body:**
```json
{
  "phone": "+1234567890"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "message": "OTP sent successfully"
  }
}
```

#### Verify OTP

Verify the OTP and receive authentication tokens.

```http
POST /auth/verify-otp
```

**Request Body:**
```json
{
  "phone": "+1234567890",
  "code": "123456"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "token": "jwt_token",
    "refreshToken": "refresh_token",
    "user": {
      "id": "user_id",
      "username": "username",
      "datingType": "Active",
      "isVerified": false,
      "profileCompleteness": 20
    }
  }
}
```

#### Refresh Token

Refresh an expired JWT token.

```http
POST /auth/refresh
```

**Request Body:**
```json
{
  "refreshToken": "refresh_token"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "token": "new_jwt_token"
  }
}
```

### Profile

#### Get My Profile

Get the authenticated user's profile.

```http
GET /profile/me
```

**Response:**
```json
{
  "success": true,
  "data": {
    "userId": "user_id",
    "username": "username",
    "datingType": "Sincere",
    "datingTypeDisplay": {
      "label": "Sincere",
      "emoji": "💝",
      "color": "#4ECDC4"
    },
    "profileCompleteness": 85,
    "pepperBalance": 42,
    "isVerified": true,
    "bio": "Looking for meaningful connections...",
    "photoUrls": ["url1", "url2"],
    "interests": ["hiking", "cooking", "travel"],
    "location": {
      "latitude": 34.0522,
      "longitude": -118.2437,
      "accuracy": 50,
      "lastUpdated": "2025-07-27T12:00:00Z"
    },
    "badgeShowcase": [
      {
        "badgeId": "badge_id",
        "name": "Rising Star",
        "iconUrl": "url",
        "awardedAt": "2025-07-01T12:00:00Z"
      }
    ]
  }
}
```

#### Update Profile

Update user profile information.

```http
PUT /profile
```

**Request Body:**
```json
{
  "bio": "New bio text",
  "interests": ["hiking", "cooking", "travel"],
  "photoUrls": ["url1", "url2"],
  "location": {
    "latitude": 34.0522,
    "longitude": -118.2437,
    "accuracy": 50
  }
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "profileCompleteness": 90
  }
}
```

### Discovery

#### Get Discovery Feed

Get profiles for discovery based on filters and preferences.

```http
POST /discovery/feed?page=1
```

**Request Body:**
```json
{
  "radiusKm": 50,
  "datingTypes": ["Active", "Sincere"],
  "ageRange": {
    "min": 25,
    "max": 35
  },
  "isPepperPlus": false
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "profiles": [
      {
        "id": "user_id",
        "username": "username",
        "datingType": "Active",
        "age": 28,
        "bio": "Adventure seeker...",
        "photoUrls": ["url1", "url2"],
        "interests": ["surfing", "yoga"],
        "distance": 12.5,
        "discoveryScore": 0.85,
        "isVerified": true,
        "badges": [
          {
            "name": "Popular",
            "iconUrl": "url"
          }
        ]
      }
    ],
    "hasMore": true,
    "filtersApplied": {
      "radiusKm": 50,
      "datingTypes": ["Active", "Sincere"],
      "ageRange": { "min": 25, "max": 35 }
    },
    "experimentWeights": {
      "proximity": 0.4,
      "activity": 0.3,
      "intentSimilarity": 0.2,
      "reviewScore": 0.1
    }
  }
}
```

#### Track Profile View

Track when a user views a profile in discovery.

```http
POST /discovery/track/view
```

**Request Body:**
```json
{
  "profileId": "viewed_user_id",
  "position": 3,
  "score": 0.85,
  "distance": 12.5,
  "experimentWeights": {
    "proximity": 0.4,
    "activity": 0.3,
    "intentSimilarity": 0.2,
    "reviewScore": 0.1
  }
}
```

#### Track Discovery Action

Track user actions in discovery (follow, skip, view full profile).

```http
POST /discovery/track/action
```

**Request Body:**
```json
{
  "action": "follow",
  "profileId": "target_user_id",
  "scrollDepth": 0.75,
  "timeOnFeed": 45.2,
  "position": 8
}
```

### Discovery Filters

#### Get User Filters

Get saved discovery filters.

```http
GET /discovery-filters
```

**Response:**
```json
{
  "success": true,
  "data": {
    "filters": {
      "distanceKm": 25,
      "minAge": 25,
      "maxAge": 35,
      "datingTypes": ["Sincere", "Chill"],
      "hasPhotos": true,
      "isVerified": false
    },
    "availableFilters": {
      "distanceOptions": [10, 25, 50, 100],
      "datingTypes": ["Active", "Sincere", "Fun", "Chill"],
      "pepperPlusOnly": {
        "isVerified": true,
        "hasRecentActivity": true
      }
    }
  }
}
```

#### Update Filters

Save discovery filter preferences.

```http
PUT /discovery-filters
```

**Request Body:**
```json
{
  "distanceKm": 50,
  "minAge": 22,
  "maxAge": 32,
  "datingTypes": ["Active", "Fun"],
  "hasPhotos": true,
  "isVerified": true
}
```

### Follows

#### Follow User

Follow another user.

```http
POST /follows/:userId
```

**Response:**
```json
{
  "success": true,
  "data": {
    "matched": true
  }
}
```

#### Unfollow User

Unfollow a user.

```http
DELETE /follows/:userId
```

### Messages

#### Get Conversations

Get all conversations for the authenticated user.

```http
GET /messages/conversations
```

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "conversation_id",
      "matchId": "match_id",
      "participants": [
        {
          "userId": "user_id",
          "username": "username",
          "profilePhotoUrl": "url",
          "datingType": "Sincere"
        }
      ],
      "lastMessage": {
        "content": "Hey there!",
        "senderId": "sender_id",
        "createdAt": "2025-07-27T12:00:00Z"
      },
      "messageCount": 42,
      "unreadCount": 3,
      "createdAt": "2025-07-26T12:00:00Z"
    }
  ]
}
```

#### Get Messages

Get messages in a conversation.

```http
GET /messages/conversations/:conversationId/messages?before=timestamp
```

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "message_id",
      "conversationId": "conversation_id",
      "senderId": "sender_id",
      "content": "Hello!",
      "createdAt": "2025-07-27T12:00:00Z",
      "readAt": "2025-07-27T12:01:00Z",
      "editedAt": null,
      "deletedAt": null
    }
  ]
}
```

#### Send Message

Send a message to a match.

```http
POST /messages/matches/:matchId
```

**Request Body:**
```json
{
  "content": "Hey, how's it going?"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "message_id",
    "conversationId": "conversation_id",
    "senderId": "sender_id",
    "content": "Hey, how's it going?",
    "createdAt": "2025-07-27T12:00:00Z"
  }
}
```

#### Send Spice Message

Send a spice message to a non-matched user (costs Pepper).

```http
POST /messages/spice
```

**Request Body:**
```json
{
  "recipientId": "recipient_user_id",
  "content": "I noticed we both love hiking! Would love to chat about favorite trails 🏔️"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "spice_message_id",
    "senderId": "sender_id",
    "recipientId": "recipient_id",
    "content": "I noticed we both love hiking!",
    "pepperCost": 3,
    "createdAt": "2025-07-27T12:00:00Z",
    "expiresAt": "2025-07-28T12:00:00Z"
  }
}
```

### Tasks

#### Get Daily Tasks

Get available daily tasks.

```http
GET /tasks
```

**Response:**
```json
{
  "success": true,
  "data": {
    "tasks": [
      {
        "type": "login",
        "title": "Daily Check-in",
        "description": "Log in to Pepper today",
        "pepperReward": 1,
        "isCompleted": true
      },
      {
        "type": "send_message",
        "title": "Start a Conversation",
        "description": "Send a message to a match",
        "pepperReward": 1,
        "isCompleted": false
      }
    ],
    "completedTasks": ["login"],
    "totalProgress": 1,
    "pepperEarned": 1
  }
}
```

#### Complete Task

Mark a task as completed and earn Pepper.

```http
POST /tasks/complete
```

**Request Body:**
```json
{
  "taskType": "send_message"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "pepperEarned": 1,
    "totalProgress": 2
  }
}
```

### Quiz

#### Get Quiz

Get the dating type quiz questions.

```http
GET /quiz
```

**Response:**
```json
{
  "success": true,
  "data": {
    "version": "v1",
    "questions": [
      {
        "id": "ideal_date",
        "question": "What's your ideal first date?",
        "options": [
          {
            "id": "adventure",
            "text": "Rock climbing followed by cocktails",
            "emoji": "🧗‍♀️"
          },
          {
            "id": "intimate",
            "text": "Coffee and deep conversation",
            "emoji": "☕"
          }
        ]
      }
    ]
  }
}
```

#### Submit Quiz

Submit quiz answers and get dating type result.

```http
POST /quiz/submit
```

**Request Body:**
```json
{
  "answers": {
    "ideal_date": "adventure",
    "relationship_pace": "fast",
    "communication_style": "playful"
  }
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "datingType": "Active",
    "confidence": 0.85,
    "breakdown": {
      "Active": 0.85,
      "Fun": 0.65,
      "Sincere": 0.35,
      "Chill": 0.15
    }
  }
}
```

### Geolocation

#### Update GPS Location

Update user location with GPS coordinates.

```http
POST /geolocation/update
```

**Request Body:**
```json
{
  "latitude": 34.0522,
  "longitude": -118.2437,
  "accuracy": 10,
  "altitude": 71,
  "speed": 0
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "updated": true,
    "location": {
      "latitude": 34.0522,
      "longitude": -118.2437,
      "city": "Los Angeles",
      "state": "CA",
      "country": "US"
    }
  }
}
```

### Push Notifications

#### Register Push Token

Register a device push token for notifications.

```http
POST /notifications/register
```

**Request Body:**
```json
{
  "token": "ExponentPushToken[xxxxxx]",
  "platform": "ios"
}
```

#### Update Push Settings

Update push notification preferences.

```http
PUT /notifications/settings
```

**Request Body:**
```json
{
  "messages": true,
  "matches": true,
  "spiceMessages": true,
  "tasks": false,
  "marketing": false
}
```

### WebSocket

#### WebSocket Connection

Connect to real-time updates via WebSocket.

```
wss://api.pepper.app/ws
```

**Authentication:**
Include JWT token as query parameter:
```
wss://api.pepper.app/ws?token=<jwt_token>
```

**Message Types:**

Incoming messages:
```json
{
  "type": "new_message",
  "data": {
    "id": "message_id",
    "conversationId": "conversation_id",
    "senderId": "sender_id",
    "content": "Hello!",
    "createdAt": "2025-07-27T12:00:00Z"
  }
}
```

```json
{
  "type": "pepper_balance_update",
  "data": {
    "newBalance": 45,
    "transaction": {
      "type": "credit",
      "amount": 1,
      "category": "daily_task",
      "description": "Completed daily tasks"
    }
  }
}
```

Outgoing messages:
```json
{
  "type": "typing",
  "data": {
    "conversationId": "conversation_id"
  }
}
```

## Error Codes

| Code | Description |
|------|-------------|
| `UNAUTHORIZED` | Invalid or missing authentication token |
| `FORBIDDEN` | User doesn't have permission for this action |
| `NOT_FOUND` | Requested resource not found |
| `VALIDATION_ERROR` | Request validation failed |
| `RATE_LIMITED` | Too many requests |
| `INSUFFICIENT_PEPPER` | Not enough Pepper balance |
| `ALREADY_EXISTS` | Resource already exists (e.g., already following) |
| `PROFILE_INCOMPLETE` | Profile completion required |
| `LOCATION_REQUIRED` | Location services must be enabled |

## Pepper Economy

### Earning Pepper

- Complete daily tasks: 1 Pepper per task (max 3/day)
- Receive positive reviews: 2-5 Pepper based on rating
- Profile completeness milestones: 5-10 Pepper
- Referral bonuses: 10 Pepper per successful referral

### Spending Pepper

- Send spice messages: 3 Pepper each
- Boost profile visibility: 5 Pepper per hour
- Unlock premium filters: 10 Pepper per month
- Special badges: 20-50 Pepper

## Rate Limits

| Action | Limit | Window |
|--------|-------|--------|
| Login/OTP | 5 | 1 minute |
| General API | 100 | 1 minute |
| Follow users | 50 | 1 hour |
| Send messages | 30 | 1 hour |
| Spice messages | 3 | 24 hours |
| Task completion | 2 | 1 hour |
| Profile updates | 10 | 1 hour |

## Best Practices

1. **Caching**: Use ETags and If-None-Match headers for efficient caching
2. **Pagination**: Always use pagination for list endpoints
3. **Error Handling**: Implement exponential backoff for rate limit errors
4. **Security**: Never expose tokens in URLs or logs
5. **Location**: Request location permissions before using discovery features

## SDK Examples

### JavaScript/TypeScript

```typescript
import axios from 'axios';

const api = axios.create({
  baseURL: 'https://api.pepper.app/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add auth token to requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('authToken');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Example: Get discovery feed
async function getDiscoveryFeed(filters = {}) {
  const response = await api.post('/discovery/feed', filters);
  return response.data.data;
}
```

### Swift (iOS)

```swift
import Foundation

class PepperAPI {
    static let shared = PepperAPI()
    private let baseURL = "https://api.pepper.app/api/v1"
    
    func request<T: Decodable>(_ endpoint: String, 
                               method: String = "GET", 
                               body: Encodable? = nil) async throws -> T {
        var request = URLRequest(url: URL(string: baseURL + endpoint)!)
        request.httpMethod = method
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        
        if let token = UserDefaults.standard.string(forKey: "authToken") {
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }
        
        if let body = body {
            request.httpBody = try JSONEncoder().encode(body)
        }
        
        let (data, _) = try await URLSession.shared.data(for: request)
        return try JSONDecoder().decode(T.self, from: data)
    }
}
```

### Kotlin (Android)

```kotlin
import retrofit2.http.*

interface PepperApiService {
    @POST("auth/send-otp")
    suspend fun sendOtp(@Body request: SendOtpRequest): ApiResponse<SendOtpResponse>
    
    @GET("profile/me")
    suspend fun getProfile(): ApiResponse<ProfileResponse>
    
    @POST("discovery/feed")
    suspend fun getDiscoveryFeed(
        @Query("page") page: Int = 1,
        @Body filters: DiscoveryFilters
    ): ApiResponse<DiscoveryFeedResponse>
}

// Interceptor for auth
class AuthInterceptor : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val token = PreferencesManager.getAuthToken()
        val request = chain.request().newBuilder()
            .apply {
                token?.let { 
                    addHeader("Authorization", "Bearer $it")
                }
            }
            .build()
        return chain.proceed(request)
    }
}
```

## Changelog

### v1.0.0 (2025-07-27)
- Initial API release
- Authentication with OTP
- Profile management
- Discovery with filters
- Messaging and spice messages
- Daily tasks and Pepper economy
- Push notifications
- WebSocket real-time updates