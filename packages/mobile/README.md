# Pepper Mobile App

The React Native mobile application for Pepper dating app, built with Expo.

## Features

- **Cross-Platform**: iOS and Android support with single codebase
- **Authentication**: Phone/email OTP-based login
- **Real-time Messaging**: WebSocket integration for instant chat
- **Push Notifications**: Engagement and match notifications
- **Location Services**: Find nearby matches
- **Camera Integration**: Photo capture and upload
- **In-App Purchases**: Pepper+ subscription support
- **Offline Support**: AsyncStorage for data persistence
- **Dark Mode**: Automatic theme switching

## Tech Stack

- **React Native 0.73** with Expo SDK 50
- **TypeScript** for type safety
- **React Navigation 6** for routing
- **React Query** for server state management
- **Zustand** for local state management
- **Expo Secure Store** for token storage
- **Socket.io Client** for real-time features
- **React Hook Form** for form handling

## Prerequisites

- Node.js 20+
- Expo CLI (`npm install -g expo-cli`)
- Expo Go app on your device (for development)
- EAS CLI for building (`npm install -g eas-cli`)

## Development Setup

1. Install dependencies:
```bash
npm install
```

2. Start the development server:
```bash
npm start
```

3. Run on specific platform:
```bash
npm run ios     # iOS Simulator
npm run android # Android Emulator
npm run web     # Web browser
```

## Project Structure

```
src/
├── components/       # Reusable UI components
├── screens/         # Screen components
│   ├── auth/       # Authentication screens
│   ├── onboarding/ # Onboarding flow
│   └── main/       # Main app screens
├── navigation/      # Navigation configuration
├── services/        # API and external services
├── hooks/          # Custom React hooks
├── contexts/       # React contexts
├── store/          # State management
├── utils/          # Utility functions
├── types/          # TypeScript types
└── constants/      # App constants
```

## Key Components

### Navigation Structure

```
Root Navigator
├── Auth Navigator (Not authenticated)
│   ├── Welcome
│   ├── Phone Input
│   └── OTP Verification
├── Onboarding Navigator (New users)
│   ├── Dating Quiz
│   ├── Profile Setup
│   ├── Photo Upload
│   └── Permissions
└── Main Navigator (Authenticated)
    ├── Discovery (Tab)
    ├── Matches (Tab)
    ├── Messages (Tab)
    ├── Pepper (Tab)
    ├── Profile (Tab)
    └── Stack Screens
        ├── Chat
        ├── User Profile
        ├── Edit Profile
        └── Settings
```

### Core Services

- **API Client**: Axios-based with automatic token refresh
- **WebSocket**: Real-time messaging and notifications
- **Push Notifications**: Expo notifications with scheduling
- **Location Services**: GPS tracking for proximity features
- **Camera/Gallery**: Photo selection and upload

## Environment Configuration

Create `.env` file:

```env
EXPO_PUBLIC_API_URL=http://localhost:3000/api/v1
EXPO_PUBLIC_WS_URL=ws://localhost:3000
```

## Building for Production

### Configure EAS

```bash
eas build:configure
```

### Build for iOS

```bash
npm run build:ios
```

### Build for Android

```bash
npm run build:android
```

### Submit to Stores

```bash
npm run submit:ios
npm run submit:android
```

## State Management

The app uses a hybrid approach:

- **Server State**: React Query for API data
- **Local State**: Zustand for UI state
- **Auth State**: React Context for authentication
- **Theme State**: React Context for theming

## Performance Optimizations

- Lazy loading of screens
- Image caching and optimization
- Memoization of expensive computations
- Virtual lists for large datasets
- Debounced search inputs

## Security

- Secure token storage with Expo SecureStore
- Biometric authentication support
- Certificate pinning for API calls
- Input validation and sanitization

## Testing

```bash
# Unit tests
npm test

# Type checking
npm run typecheck

# Linting
npm run lint
```

## Troubleshooting

### Common Issues

1. **Metro bundler issues**:
   ```bash
   npx expo start --clear
   ```

2. **iOS build failures**:
   - Clear derived data
   - Update pods: `cd ios && pod install`

3. **Android build issues**:
   - Clean gradle: `cd android && ./gradlew clean`

## Contributing

1. Follow React Native best practices
2. Maintain TypeScript strict mode
3. Add unit tests for new features
4. Update documentation
5. Test on both platforms

## Resources

- [Expo Documentation](https://docs.expo.dev)
- [React Native Docs](https://reactnative.dev)
- [React Navigation](https://reactnavigation.org)
- [React Query](https://tanstack.com/query)