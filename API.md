# Pepper API Documentation

Base URL: `http://localhost:3000/api/v1`

## Authentication

All endpoints except `/auth/request-otp` and `/auth/verify-otp` require a JWT token in the Authorization header:

```
Authorization: Bearer <token>
```

## Endpoints

### Authentication

#### Request OTP

`POST /auth/request-otp`

Send an OTP to phone number or email.

**Request:**

```json
{
  "identifier": "+1234567890",
  "type": "phone"
}
```

**Response:**

```json
{
  "sessionId": "uuid",
  "expiresAt": "2024-01-01T00:00:00Z"
}
```

#### Verify OTP

`POST /auth/verify-otp`

Verify the OTP code.

**Request:**

```json
{
  "sessionId": "uuid",
  "otp": "123456"
}
```

**Response (existing user):**

```json
{
  "isNewUser": false,
  "token": "jwt-token"
}
```

**Response (new user):**

```json
{
  "isNewUser": true,
  "registrationToken": "temp-token"
}
```

#### Complete Registration

`POST /auth/complete-registration`

Complete registration for new users.

**Request:**

```json
{
  "registrationToken": "temp-token",
  "username": "cooluser123",
  "dateOfBirth": "2000-01-01"
}
```

**Response:**

```json
{
  "token": "jwt-token",
  "user": {
    "id": "uuid",
    "username": "cooluser123",
    "datingType": "Undeclared",
    "profileCompleteness": 20
  }
}
```

### Quiz

#### Get Quiz Questions

`GET /quiz/questions`

Get the dating intent quiz questions.

**Response:**

```json
{
  "questions": [
    {
      "id": "q1",
      "text": "What's your ideal Friday night?",
      "options": [
        {
          "id": "q1_a",
          "text": "Trying a new restaurant or bar with someone special",
          "weights": { "Active": 3, "Fun": 2 }
        }
      ]
    }
  ],
  "version": "1.0"
}
```

#### Submit Quiz Answers

`POST /quiz/submit`

Submit quiz answers to determine dating type.

**Request:**

```json
{
  "answers": [
    { "questionId": "q1", "optionId": "q1_a" },
    { "questionId": "q2", "optionId": "q2_b" }
  ]
}
```

**Response:**

```json
{
  "result": {
    "datingType": "Active",
    "scores": {
      "Active": 15,
      "Sincere": 8,
      "Fun": 10,
      "Chill": 5
    },
    "confidence": 0.85
  },
  "profileCompleteness": 40
}
```

### Profile

#### Get Profile

`GET /profile` - Get current user's profile
`GET /profile/:userId` - Get another user's profile

**Response:**

```json
{
  "profile": {
    "userId": "uuid",
    "username": "cooluser123",
    "datingType": "Active",
    "profileCompleteness": 75,
    "pepperBalance": 5,
    "isVerified": false,
    "bio": "Love hiking and coffee",
    "photoUrls": ["https://..."],
    "interests": ["hiking", "coffee", "music"],
    "location": {
      "latitude": 37.7749,
      "longitude": -122.4194,
      "accuracy": 50,
      "lastUpdated": "2024-01-01T00:00:00Z"
    }
  }
}
```

#### Update Profile

`PUT /profile`

Update profile information.

**Request:**

```json
{
  "bio": "New bio text",
  "interests": ["hiking", "coffee"],
  "location": {
    "latitude": 37.7749,
    "longitude": -122.4194
  }
}
```

**Response:**

```json
{
  "success": true,
  "profileCompleteness": 85
}
```

### Daily Tasks

#### Get Daily Tasks

`GET /tasks/daily`

Get today's daily tasks and progress.

**Response:**

```json
{
  "tasks": [
    {
      "id": "login",
      "type": "login",
      "title": "Daily Check-in",
      "description": "Log in to Pepper today",
      "points": 1,
      "completed": true
    }
  ],
  "progress": {
    "userId": "uuid",
    "date": "2024-01-01",
    "completedTasks": ["login"],
    "totalProgress": 3,
    "lastPepperEarned": "2024-01-01T00:00:00Z"
  },
  "peppersToNextReward": 12
}
```

#### Complete Task

`POST /tasks/complete`

Mark a task as completed.

**Request:**

```json
{
  "taskId": "share_profile"
}
```

**Response:**

```json
{
  "success": true,
  "pepperEarned": false,
  "totalProgress": 4,
  "newPepperBalance": 5
}
```

### Follows & Matches

#### Follow User

`POST /follow`

Follow another user.

**Request:**

```json
{
  "userId": "uuid"
}
```

**Response:**

```json
{
  "success": true,
  "matched": true
}
```

#### Unfollow User

`POST /unfollow`

Unfollow a user.

**Request:**

```json
{
  "userId": "uuid"
}
```

**Response:**

```json
{
  "success": true
}
```

#### Get Follow Stats

`GET /users/:userId/follow-stats`

Get follow statistics for a user.

**Response:**

```json
{
  "followerCount": 150,
  "followingCount": 200,
  "isFollowing": true,
  "isFollowedBy": false,
  "isMatched": false
}
```

#### Get Followers

`GET /users/:userId/followers?limit=50&offset=0`

Get a user's followers.

**Response:**

```json
{
  "users": [
    {
      "id": "uuid",
      "username": "user123",
      "datingType": "Fun",
      "profilePhotoUrl": "https://...",
      "followedAt": "2024-01-01T00:00:00Z"
    }
  ],
  "hasMore": true
}
```

#### Get Following

`GET /users/:userId/following?limit=50&offset=0`

Get users that a user is following.

**Response:** Same format as followers

#### Get Matches

`GET /matches`

Get current user's matches.

**Response:**

```json
{
  "matches": [
    {
      "matchId": "uuid",
      "userId": "uuid",
      "username": "matchuser",
      "datingType": "Sincere",
      "profilePhotoUrl": "https://...",
      "matchedAt": "2024-01-01T00:00:00Z",
      "streakCount": 5,
      "lastMessageAt": "2024-01-02T00:00:00Z"
    }
  ]
}
```

### Messaging

#### Send Message

`POST /messages/send`

Send a message to a match.

**Request:**

```json
{
  "matchId": "uuid",
  "content": "Hey! How's it going?"
}
```

**Response:**

```json
{
  "message": {
    "id": "uuid",
    "conversationId": "uuid",
    "senderId": "uuid",
    "content": "Hey! How's it going?",
    "createdAt": "2024-01-01T00:00:00Z"
  }
}
```

#### Get Conversation

`GET /conversations/:matchId`

Get conversation details for a match.

**Response:**

```json
{
  "conversation": {
    "id": "uuid",
    "matchId": "uuid",
    "participants": [
      {
        "userId": "uuid",
        "username": "user123",
        "profilePhotoUrl": "https://...",
        "datingType": "Fun"
      }
    ],
    "lastMessage": {
      "content": "See you soon!",
      "senderId": "uuid",
      "createdAt": "2024-01-01T00:00:00Z"
    },
    "messageCount": 42,
    "unreadCount": 3,
    "createdAt": "2024-01-01T00:00:00Z"
  }
}
```

#### Get Messages

`GET /conversations/:conversationId/messages?limit=50&before=2024-01-01T00:00:00Z`

Get messages in a conversation.

**Response:**

```json
{
  "messages": [
    {
      "id": "uuid",
      "conversationId": "uuid",
      "senderId": "uuid",
      "content": "Hello!",
      "createdAt": "2024-01-01T00:00:00Z",
      "readAt": "2024-01-01T00:05:00Z"
    }
  ],
  "hasMore": true
}
```

#### Send Spice Message

`POST /messages/spice`

Send a one-way message using peppers.

**Request:**

```json
{
  "recipientId": "uuid",
  "content": "I think we'd really vibe! Want to connect?"
}
```

**Response:**

```json
{
  "spiceMessage": {
    "id": "uuid",
    "senderId": "uuid",
    "recipientId": "uuid",
    "content": "I think we'd really vibe! Want to connect?",
    "pepperCost": 1,
    "createdAt": "2024-01-01T00:00:00Z",
    "expiresAt": "2024-01-04T00:00:00Z"
  },
  "newPepperBalance": 4
}
```

#### Get Spice Messages

`GET /messages/spice/received`

Get received spice messages.

**Response:**

```json
{
  "messages": [
    {
      "id": "uuid",
      "senderId": "uuid",
      "recipientId": "uuid",
      "content": "Hey, loved your profile!",
      "pepperCost": 1,
      "createdAt": "2024-01-01T00:00:00Z",
      "expiresAt": "2024-01-04T00:00:00Z",
      "sender": {
        "username": "cooluser",
        "profilePhotoUrl": "https://...",
        "datingType": "Sincere"
      }
    }
  ]
}
```

### Discovery

#### Get Discovery Feed

`POST /discovery/feed?page=1`

Get personalized discovery feed.

**Request:**

```json
{
  "radiusKm": 50,
  "datingTypes": ["Active", "Fun"],
  "ageRange": {
    "min": 25,
    "max": 35
  }
}
```

**Response:**

```json
{
  "profiles": [
    {
      "id": "uuid",
      "username": "adventurer",
      "datingType": "Active",
      "age": 28,
      "bio": "Love hiking and coffee",
      "photoUrls": ["https://..."],
      "interests": ["hiking", "coffee"],
      "distance": 5.2,
      "discoveryScore": 85.5,
      "isVerified": true,
      "badges": [
        {
          "name": "Conversation Catalyst",
          "iconUrl": "https://..."
        }
      ]
    }
  ],
  "hasMore": true,
  "filtersApplied": {
    "radiusKm": 50,
    "datingTypes": ["Active", "Fun"],
    "ageRange": { "min": 25, "max": 35 }
  }
}
```

#### Update Location

`PUT /discovery/location`

Update your location for discovery.

**Request:**

```json
{
  "latitude": 37.7749,
  "longitude": -122.4194,
  "accuracy": 50
}
```

**Response:**

```json
{
  "success": true,
  "lastUpdated": "2024-01-01T00:00:00Z"
}
```

## Error Responses

All errors follow this format:

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "message": "Detailed error message"
}
```

Common status codes:

- 400: Bad Request
- 401: Unauthorized
- 403: Forbidden
- 404: Not Found
- 409: Conflict
- 429: Too Many Requests
- 500: Internal Server Error
