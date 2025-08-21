import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';
import { randomString, randomIntBetween } from 'https://jslib.k6.io/k6-utils/1.2.0/index.js';

// Custom metrics
const authSuccessRate = new Rate('auth_success_rate');
const matchRate = new Rate('match_success_rate');
const messageDeliveryTime = new Trend('message_delivery_time');
const pepperEarnRate = new Rate('pepper_earn_rate');
const discoveryLoadTime = new Trend('discovery_load_time');
const apiErrors = new Counter('api_errors');

// Test configuration
export const options = {
  scenarios: {
    // New user onboarding flow
    onboarding: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '2m', target: 20 },  // Ramp up to 20 new users
        { duration: '5m', target: 20 },  // Stay at 20 for 5 minutes
        { duration: '2m', target: 0 },   // Ramp down
      ],
      exec: 'onboardingFlow',
    },
    
    // Active user dating behavior
    activeUsers: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '3m', target: 50 },  // 50 active users
        { duration: '10m', target: 100 }, // Peak at 100 users
        { duration: '5m', target: 50 },  // Scale back
        { duration: '2m', target: 0 },   // Ramp down
      ],
      exec: 'activeUserFlow',
    },
    
    // Real-time messaging load
    messaging: {
      executor: 'constant-vus',
      vus: 30,
      duration: '15m',
      exec: 'messagingFlow',
    },
    
    // Pepper economy stress test
    pepperEconomy: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '2m', target: 25 },
        { duration: '8m', target: 25 },
        { duration: '2m', target: 0 },
      ],
      exec: 'pepperEconomyFlow',
    },
  },
  
  thresholds: {
    http_req_duration: ['p(95)<2000'], // 95% of requests under 2s
    http_req_failed: ['rate<0.02'],    // Error rate under 2%
    auth_success_rate: ['rate>0.95'],  // 95% auth success
    match_success_rate: ['rate>0.8'],  // 80% match success
    message_delivery_time: ['p(90)<500'], // 90% messages under 500ms
    pepper_earn_rate: ['rate>0.9'],    // 90% pepper earning success
    discovery_load_time: ['p(95)<1500'], // Discovery loads under 1.5s
    api_errors: ['count<100'],         // Less than 100 API errors total
  },
};

// Base URL configuration
const BASE_URL = __ENV.API_BASE_URL || 'http://localhost:3001';

// Test data generators
function generatePhoneNumber() {
  return `+1555${randomIntBetween(1000000, 9999999)}`;
}

function generateUserProfile() {
  const firstNames = ['Alex', 'Jordan', 'Taylor', 'Casey', 'Morgan', 'Riley', 'Sage', 'Quinn'];
  const interests = ['hiking', 'coffee', 'music', 'travel', 'cooking', 'reading', 'art', 'fitness'];
  const pronouns = ['he/him', 'she/her', 'they/them'];
  
  return {
    firstName: firstNames[randomIntBetween(0, firstNames.length - 1)],
    age: randomIntBetween(18, 45),
    bio: `I love ${interests[randomIntBetween(0, interests.length - 1)]} and ${interests[randomIntBetween(0, interests.length - 1)]}!`,
    pronouns: pronouns[randomIntBetween(0, pronouns.length - 1)],
    interests: interests.slice(0, randomIntBetween(3, 6))
  };
}

function authenticateUser(phoneNumber) {
  // Send OTP
  const otpResponse = http.post(`${BASE_URL}/api/auth/send-otp`, {
    phoneNumber: phoneNumber,
    type: 'sms'
  });
  
  const otpSuccess = check(otpResponse, {
    'OTP sent successfully': (r) => r.status === 200,
    'OTP response has success': (r) => JSON.parse(r.body).success === true,
  });
  
  authSuccessRate.add(otpSuccess);
  
  if (!otpSuccess) {
    apiErrors.add(1);
    return null;
  }
  
  sleep(1); // Simulate user receiving and entering OTP
  
  // Verify OTP
  const verifyResponse = http.post(`${BASE_URL}/api/auth/verify-otp`, {
    phoneNumber: phoneNumber,
    code: '123456', // Test OTP
    deviceInfo: {
      platform: 'ios',
      version: '17.0',
      deviceId: `test-${randomString(10)}`
    }
  });
  
  const verifySuccess = check(verifyResponse, {
    'OTP verified successfully': (r) => r.status === 200,
    'Auth tokens received': (r) => {
      const body = JSON.parse(r.body);
      return body.accessToken && body.refreshToken;
    },
  });
  
  authSuccessRate.add(verifySuccess);
  
  if (!verifySuccess) {
    apiErrors.add(1);
    return null;
  }
  
  const authData = JSON.parse(verifyResponse.body);
  return {
    accessToken: authData.accessToken,
    refreshToken: authData.refreshToken,
    userId: authData.user.id,
    isNewUser: authData.user.isNewUser
  };
}

function completeOnboarding(authToken, userProfile) {
  const headers = {
    'Authorization': `Bearer ${authToken}`,
    'Content-Type': 'application/json',
  };
  
  // Update profile
  const profileResponse = http.put(`${BASE_URL}/api/profile`, userProfile, { headers });
  
  check(profileResponse, {
    'Profile updated successfully': (r) => r.status === 200,
  });
  
  sleep(2); // Simulate user taking photos, etc.
  
  // Complete dating questionnaire
  const questionnaireAnswers = {
    lookingFor: 'serious',
    physicalChemistry: 'important',
    idealFirstDate: 'coffee',
    conflictStyle: 'discuss',
    loveLanguage: 'quality-time',
    financialImportance: 'somewhat',
    familyRole: 'important',
    affectionStyle: 'acts-of-service'
  };
  
  const questionnaireResponse = http.post(`${BASE_URL}/api/quiz/submit`, questionnaireAnswers, { headers });
  
  check(questionnaireResponse, {
    'Questionnaire submitted successfully': (r) => r.status === 200,
  });
  
  sleep(1);
  
  // Set location preferences
  const locationResponse = http.post(`${BASE_URL}/api/profile/location`, {
    latitude: 40.7128 + (Math.random() - 0.5) * 0.1, // NYC area
    longitude: -74.0060 + (Math.random() - 0.5) * 0.1,
    searchRadius: randomIntBetween(10, 50)
  }, { headers });
  
  check(locationResponse, {
    'Location set successfully': (r) => r.status === 200,
  });
}

function performDiscovery(authToken) {
  const headers = {
    'Authorization': `Bearer ${authToken}`,
    'Content-Type': 'application/json',
  };
  
  const startTime = Date.now();
  
  // Get discovery feed
  const discoveryResponse = http.get(`${BASE_URL}/api/discovery/feed`, { headers });
  
  const loadTime = Date.now() - startTime;
  discoveryLoadTime.add(loadTime);
  
  const discoverySuccess = check(discoveryResponse, {
    'Discovery feed loaded': (r) => r.status === 200,
    'Has profiles to show': (r) => {
      const body = JSON.parse(r.body);
      return body.profiles && body.profiles.length > 0;
    },
  });
  
  if (!discoverySuccess) {
    apiErrors.add(1);
    return [];
  }
  
  const profiles = JSON.parse(discoveryResponse.body).profiles;
  
  // Simulate swiping behavior
  const swipeActions = ['like', 'pass', 'super-like'];
  const swipeWeights = [0.6, 0.35, 0.05]; // 60% like, 35% pass, 5% super-like
  
  for (let i = 0; i < Math.min(profiles.length, randomIntBetween(3, 8)); i++) {
    const profile = profiles[i];
    const action = weightedChoice(swipeActions, swipeWeights);
    
    const swipeResponse = http.post(`${BASE_URL}/api/discovery/swipe`, {
      profileId: profile.id,
      action: action
    }, { headers });
    
    const swipeSuccess = check(swipeResponse, {
      'Swipe action recorded': (r) => r.status === 200,
    });
    
    if (swipeSuccess && action === 'like') {
      const swipeResult = JSON.parse(swipeResponse.body);
      if (swipeResult.isMatch) {
        matchRate.add(true);
      }
    }
    
    sleep(randomIntBetween(2, 5)); // Realistic swipe timing
  }
  
  return profiles;
}

function performMessaging(authToken, userId) {
  const headers = {
    'Authorization': `Bearer ${authToken}`,
    'Content-Type': 'application/json',
  };
  
  // Get matches
  const matchesResponse = http.get(`${BASE_URL}/api/matches`, { headers });
  
  if (!check(matchesResponse, { 'Matches loaded': (r) => r.status === 200 })) {
    apiErrors.add(1);
    return;
  }
  
  const matches = JSON.parse(matchesResponse.body).matches;
  
  if (matches.length === 0) return;
  
  // Select random match to message
  const match = matches[randomIntBetween(0, matches.length - 1)];
  
  // Send message
  const messages = [
    "Hey! How's your day going?",
    "I love your profile! What's your favorite hiking spot?",
    "Great photos! Are you into photography?",
    "What's the best coffee shop in your area?",
    "I see we both love music! What's your favorite genre?"
  ];
  
  const messageContent = messages[randomIntBetween(0, messages.length - 1)];
  const messageStartTime = Date.now();
  
  const messageResponse = http.post(`${BASE_URL}/api/chat/send`, {
    recipientId: match.id,
    content: messageContent,
    type: 'text'
  }, { headers });
  
  const messageTime = Date.now() - messageStartTime;
  messageDeliveryTime.add(messageTime);
  
  check(messageResponse, {
    'Message sent successfully': (r) => r.status === 200,
  });
  
  sleep(randomIntBetween(30, 120)); // Wait before next message
}

function performPepperEconomyActions(authToken) {
  const headers = {
    'Authorization': `Bearer ${authToken}`,
    'Content-Type': 'application/json',
  };
  
  // Get daily tasks
  const tasksResponse = http.get(`${BASE_URL}/api/tasks/daily`, { headers });
  
  if (!check(tasksResponse, { 'Tasks loaded': (r) => r.status === 200 })) {
    apiErrors.add(1);
    return;
  }
  
  const tasks = JSON.parse(tasksResponse.body).tasks;
  
  // Complete some tasks
  for (const task of tasks.slice(0, randomIntBetween(1, 3))) {
    if (task.completed) continue;
    
    let taskResponse;
    
    switch (task.type) {
      case 'view-profiles':
        // Already completed through discovery
        taskResponse = http.post(`${BASE_URL}/api/tasks/complete`, {
          taskId: task.id
        }, { headers });
        break;
        
      case 'send-message':
        // Already completed through messaging
        taskResponse = http.post(`${BASE_URL}/api/tasks/complete`, {
          taskId: task.id
        }, { headers });
        break;
        
      case 'login-daily':
        taskResponse = http.post(`${BASE_URL}/api/tasks/complete`, {
          taskId: task.id
        }, { headers });
        break;
    }
    
    if (taskResponse) {
      const taskSuccess = check(taskResponse, {
        'Task completed': (r) => r.status === 200,
      });
      
      pepperEarnRate.add(taskSuccess);
      
      if (!taskSuccess) {
        apiErrors.add(1);
      }
    }
    
    sleep(1);
  }
  
  // Check pepper balance
  const balanceResponse = http.get(`${BASE_URL}/api/profile/peppers`, { headers });
  
  check(balanceResponse, {
    'Pepper balance retrieved': (r) => r.status === 200,
  });
  
  const balance = JSON.parse(balanceResponse.body).balance;
  
  // Occasionally spend peppers on Spice Up
  if (balance > 0 && Math.random() < 0.3) { // 30% chance to spend
    const spiceUpResponse = http.post(`${BASE_URL}/api/pepper/spice-up`, {
      matchId: 'random-match-id' // Would be actual match ID
    }, { headers });
    
    check(spiceUpResponse, {
      'Spice Up activated': (r) => r.status === 200,
    });
  }
}

// Utility function for weighted random choice
function weightedChoice(choices, weights) {
  const random = Math.random();
  let sum = 0;
  
  for (let i = 0; i < choices.length; i++) {
    sum += weights[i];
    if (random <= sum) {
      return choices[i];
    }
  }
  
  return choices[choices.length - 1];
}

// Test scenarios
export function onboardingFlow() {
  const phoneNumber = generatePhoneNumber();
  const userProfile = generateUserProfile();
  
  // Authenticate
  const auth = authenticateUser(phoneNumber);
  if (!auth) return;
  
  // Complete onboarding for new users
  if (auth.isNewUser) {
    completeOnboarding(auth.accessToken, userProfile);
  }
  
  // Perform initial discovery
  performDiscovery(auth.accessToken);
  
  sleep(randomIntBetween(10, 30));
}

export function activeUserFlow() {
  const phoneNumber = generatePhoneNumber();
  
  // Authenticate existing user
  const auth = authenticateUser(phoneNumber);
  if (!auth) return;
  
  // Mixed activity pattern
  const activities = ['discovery', 'messaging', 'tasks'];
  const activityCount = randomIntBetween(2, 4);
  
  for (let i = 0; i < activityCount; i++) {
    const activity = activities[randomIntBetween(0, activities.length - 1)];
    
    switch (activity) {
      case 'discovery':
        performDiscovery(auth.accessToken);
        break;
      case 'messaging':
        performMessaging(auth.accessToken, auth.userId);
        break;
      case 'tasks':
        performPepperEconomyActions(auth.accessToken);
        break;
    }
    
    sleep(randomIntBetween(30, 90));
  }
}

export function messagingFlow() {
  const phoneNumber = generatePhoneNumber();
  
  const auth = authenticateUser(phoneNumber);
  if (!auth) return;
  
  // Focus on messaging activities
  for (let i = 0; i < randomIntBetween(5, 15); i++) {
    performMessaging(auth.accessToken, auth.userId);
    sleep(randomIntBetween(60, 180)); // 1-3 minutes between messages
  }
}

export function pepperEconomyFlow() {
  const phoneNumber = generatePhoneNumber();
  
  const auth = authenticateUser(phoneNumber);
  if (!auth) return;
  
  // Focus on pepper economy
  for (let i = 0; i < randomIntBetween(3, 8); i++) {
    performPepperEconomyActions(auth.accessToken);
    sleep(randomIntBetween(30, 60));
  }
}