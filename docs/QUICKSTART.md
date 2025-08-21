# Pepper API Quick Start Guide

## Getting Started

This guide will help you integrate with the Pepper API in under 5 minutes.

### 1. Authentication Flow

The Pepper API uses phone number authentication with OTP verification.

```javascript
// Step 1: Send OTP
const sendOTP = async (phoneNumber) => {
  const response = await fetch('https://api.pepper.app/api/v1/auth/send-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: phoneNumber })
  });
  return response.json();
};

// Step 2: Verify OTP
const verifyOTP = async (phoneNumber, code) => {
  const response = await fetch('https://api.pepper.app/api/v1/auth/verify-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: phoneNumber, code })
  });
  
  const data = await response.json();
  if (data.success) {
    // Store tokens securely
    localStorage.setItem('authToken', data.data.token);
    localStorage.setItem('refreshToken', data.data.refreshToken);
    return data.data.user;
  }
};
```

### 2. Making Authenticated Requests

Include the JWT token in all authenticated requests:

```javascript
const authenticatedFetch = async (url, options = {}) => {
  const token = localStorage.getItem('authToken');
  
  return fetch(url, {
    ...options,
    headers: {
      ...options.headers,
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    }
  });
};
```

### 3. Core Features

#### Discovery Feed

Get potential matches based on user preferences:

```javascript
const getDiscoveryProfiles = async (page = 1) => {
  const response = await authenticatedFetch(
    `https://api.pepper.app/api/v1/discovery/feed?page=${page}`,
    {
      method: 'POST',
      body: JSON.stringify({
        radiusKm: 50,
        ageRange: { min: 25, max: 35 }
      })
    }
  );
  
  const data = await response.json();
  return data.data.profiles;
};
```

#### Following Users

Follow a user and potentially create a match:

```javascript
const followUser = async (userId) => {
  const response = await authenticatedFetch(
    `https://api.pepper.app/api/v1/follows/${userId}`,
    { method: 'POST' }
  );
  
  const data = await response.json();
  if (data.data.matched) {
    console.log('It\'s a match! 🎉');
  }
};
```

#### Sending Messages

Send a message to a matched user:

```javascript
const sendMessage = async (matchId, content) => {
  const response = await authenticatedFetch(
    `https://api.pepper.app/api/v1/messages/matches/${matchId}`,
    {
      method: 'POST',
      body: JSON.stringify({ content })
    }
  );
  
  return response.json();
};
```

### 4. WebSocket Connection

Connect to real-time updates:

```javascript
const connectWebSocket = (token) => {
  const ws = new WebSocket(`wss://api.pepper.app/ws?token=${token}`);
  
  ws.onopen = () => {
    console.log('Connected to Pepper real-time updates');
  };
  
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    
    switch (message.type) {
      case 'new_message':
        // Handle new message
        console.log('New message:', message.data);
        break;
      case 'new_match':
        // Handle new match
        console.log('New match!', message.data);
        break;
      case 'pepper_balance_update':
        // Handle Pepper balance update
        console.log('Pepper balance:', message.data.newBalance);
        break;
    }
  };
  
  return ws;
};
```

### 5. Error Handling

Always handle errors gracefully:

```javascript
const apiCall = async (url, options) => {
  try {
    const response = await authenticatedFetch(url, options);
    const data = await response.json();
    
    if (!data.success) {
      // Handle API error
      console.error('API Error:', data.error);
      
      if (data.error.code === 'UNAUTHORIZED') {
        // Refresh token or redirect to login
      } else if (data.error.code === 'RATE_LIMITED') {
        // Implement backoff strategy
      }
    }
    
    return data;
  } catch (error) {
    // Handle network error
    console.error('Network Error:', error);
  }
};
```

## Complete Example

Here's a complete example of a basic Pepper integration:

```javascript
class PepperClient {
  constructor() {
    this.baseURL = 'https://api.pepper.app/api/v1';
    this.token = null;
    this.ws = null;
  }

  async authenticate(phoneNumber, otpCode) {
    if (!otpCode) {
      // Send OTP
      return this.request('/auth/send-otp', {
        method: 'POST',
        body: { phone: phoneNumber }
      });
    } else {
      // Verify OTP
      const response = await this.request('/auth/verify-otp', {
        method: 'POST',
        body: { phone: phoneNumber, code: otpCode }
      });
      
      if (response.success) {
        this.token = response.data.token;
        this.connectWebSocket();
        return response.data.user;
      }
    }
  }

  async request(endpoint, options = {}) {
    const url = this.baseURL + endpoint;
    const headers = { 'Content-Type': 'application/json' };
    
    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }
    
    const response = await fetch(url, {
      ...options,
      headers: { ...headers, ...options.headers },
      body: options.body ? JSON.stringify(options.body) : undefined
    });
    
    return response.json();
  }

  connectWebSocket() {
    if (this.ws) this.ws.close();
    
    this.ws = new WebSocket(`wss://api.pepper.app/ws?token=${this.token}`);
    
    this.ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      this.handleRealtimeUpdate(message);
    };
  }

  handleRealtimeUpdate(message) {
    // Override this method to handle real-time updates
    console.log('Realtime update:', message);
  }

  // API Methods
  getProfile() {
    return this.request('/profile/me');
  }

  updateProfile(updates) {
    return this.request('/profile', {
      method: 'PUT',
      body: updates
    });
  }

  getDiscoveryFeed(filters = {}, page = 1) {
    return this.request(`/discovery/feed?page=${page}`, {
      method: 'POST',
      body: filters
    });
  }

  followUser(userId) {
    return this.request(`/follows/${userId}`, { method: 'POST' });
  }

  sendMessage(matchId, content) {
    return this.request(`/messages/matches/${matchId}`, {
      method: 'POST',
      body: { content }
    });
  }

  completeDailyTask(taskType) {
    return this.request('/tasks/complete', {
      method: 'POST',
      body: { taskType }
    });
  }
}

// Usage
const pepper = new PepperClient();

// Authenticate
const user = await pepper.authenticate('+1234567890', '123456');

// Get discovery feed
const profiles = await pepper.getDiscoveryFeed({ radiusKm: 50 });

// Follow someone
const result = await pepper.followUser(profiles[0].id);
if (result.data.matched) {
  // Send a message
  await pepper.sendMessage(result.data.matchId, 'Hey there! 👋');
}
```

## Next Steps

1. Review the full [API Documentation](./API.md)
2. Implement proper token refresh logic
3. Add comprehensive error handling
4. Set up push notifications
5. Implement offline support

## Support

For questions or issues:
- Email: api@pepper.app
- Discord: discord.gg/pepper
- GitHub: github.com/pepper-dating/api-docs