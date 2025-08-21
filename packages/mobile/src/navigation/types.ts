export type MainTabParamList = {
  Discovery: undefined;
  Matches: undefined;
  Messages: undefined;
  Pepper: undefined;
  Profile: undefined;
};

export type MainStackParamList = {
  MainTabs: undefined;
  Chat: {
    matchId: string;
    conversationId?: string;
    matchName?: string;
  };
  UserProfile: {
    userId: string;
  };
  EditProfile: undefined;
  Settings: undefined;
  BlockedUsers: undefined;
};

export type AuthStackParamList = {
  Welcome: undefined;
  Login: undefined;
  Register: undefined;
  ForgotPassword: undefined;
  Verification: {
    email: string;
  };
};