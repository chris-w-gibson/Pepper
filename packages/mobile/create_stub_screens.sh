#\!/bin/bash

# Create stub screens for navigation
screens=(
  "onboarding/DatingQuizScreen"
  "onboarding/ProfileSetupScreen"
  "onboarding/PhotoUploadScreen"
  "onboarding/LocationPermissionScreen"
  "onboarding/NotificationPermissionScreen"
  "main/DiscoveryScreen"
  "main/MatchesScreen"
  "main/MessagesListScreen"
  "main/ProfileScreen"
  "main/PepperScreen"
  "main/ChatScreen"
  "main/UserProfileScreen"
  "main/EditProfileScreen"
  "main/SettingsScreen"
)

for screen in "${screens[@]}"; do
  dir=$(dirname "src/screens/$screen.tsx")
  filename=$(basename "$screen")
  
  cat > "src/screens/$screen.tsx" << SCREEN
import React from 'react';
import { StubScreen } from '../StubScreen';

export function $filename() {
  return <StubScreen name="$filename" />;
}
SCREEN
done

echo "Created stub screens"
