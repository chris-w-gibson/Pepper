# Pepper API Documentation

Welcome to the Pepper API documentation. This comprehensive guide covers everything you need to integrate with the Pepper dating platform.

## 📚 Documentation Structure

### Core Documentation

- **[API Reference](./API.md)** - Complete API endpoint reference with examples
- **[Quick Start Guide](./QUICKSTART.md)** - Get up and running in 5 minutes
- **[Feature Documentation](./API_FEATURES.md)** - Deep dive into Pepper's unique features
- **[Migration Guide](./MIGRATION_GUIDE.md)** - Migrate from other platforms to Pepper

### API Overview

The Pepper API is organized around REST principles with:
- **JSON** request/response format
- **JWT** authentication
- **WebSocket** real-time updates
- **Rate limiting** for fair usage
- **Comprehensive error codes**

## 🚀 Getting Started

### 1. Authentication

```bash
# Send OTP
curl -X POST https://api.pepper.app/api/v1/auth/send-otp \
  -H "Content-Type: application/json" \
  -d '{"phone": "+1234567890"}'

# Verify OTP
curl -X POST https://api.pepper.app/api/v1/auth/verify-otp \
  -H "Content-Type: application/json" \
  -d '{"phone": "+1234567890", "code": "123456"}'
```

### 2. Make Your First Request

```bash
# Get your profile
curl -X GET https://api.pepper.app/api/v1/profile/me \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### 3. Explore Features

- **Discovery Feed** - Find compatible matches nearby
- **Messaging** - Real-time chat with matches
- **Spice Messages** - Premium messages to non-matches
- **Daily Tasks** - Earn Pepper currency
- **Reviews & Badges** - Build your reputation

## 🎯 Key Features

### Dating Type System

Pepper uses a unique personality-based matching system:
- 🔥 **Active** - Passionate and adventurous
- 💝 **Sincere** - Seeking genuine connections
- 🎉 **Fun** - Lighthearted and social
- 😎 **Chill** - Relaxed and easygoing

### Pepper Economy

Users earn and spend Pepper (💎) currency:
- **Earn**: Complete tasks, receive reviews, referrals
- **Spend**: Send spice messages, boost profile, unlock features

### Advanced Discovery

Smart algorithm considers:
- Geographic proximity
- Dating type compatibility
- Activity level
- User reviews and badges

### Real-time Features

WebSocket connection provides:
- Instant message delivery
- Typing indicators
- Online status
- Balance updates
- Match notifications

## 📱 Platform SDKs

### Official SDKs
- [JavaScript/TypeScript](https://github.com/pepper-dating/js-sdk)
- [Swift (iOS)](https://github.com/pepper-dating/swift-sdk)
- [Kotlin (Android)](https://github.com/pepper-dating/kotlin-sdk)
- [React Native](https://github.com/pepper-dating/react-native-sdk)

### Community SDKs
- [Python](https://github.com/community/pepper-python)
- [Ruby](https://github.com/community/pepper-ruby)
- [Go](https://github.com/community/pepper-go)

## 🔧 Development Tools

### Postman Collection
Download our [Postman collection](https://www.postman.com/pepper-api/workspace/pepper-public/collection/pepper-api-v1) for easy API exploration.

### OpenAPI Specification
Access our [OpenAPI 3.0 spec](./openapi.yaml) for code generation and testing.

### Webhook Testing
Use [ngrok](https://ngrok.com) or [localtunnel](https://localtunnel.me) for local webhook development.

## 📊 API Status

- **Status Page**: https://status.pepper.app
- **Uptime**: 99.9% SLA
- **Response Time**: <200ms average
- **Rate Limits**: See [documentation](./API.md#rate-limits)

## 🆘 Support

### Resources
- **Developer Forum**: https://developers.pepper.app
- **Stack Overflow**: Tag questions with `pepper-api`
- **Discord**: https://discord.gg/pepper-dev
- **Email**: api-support@pepper.app

### Common Issues

1. **Rate Limiting**
   - Implement exponential backoff
   - Check `X-RateLimit-*` headers

2. **Authentication Errors**
   - Ensure token hasn't expired
   - Implement token refresh logic

3. **Location Services**
   - GPS required for discovery
   - Handle permission requests

4. **WebSocket Disconnections**
   - Implement automatic reconnection
   - Handle offline queue

## 🔒 Security

### Best Practices
- Never expose JWT tokens in URLs
- Use HTTPS for all requests
- Implement certificate pinning on mobile
- Store tokens securely (Keychain/Keystore)
- Validate webhook signatures

### Responsible Disclosure
Report security vulnerabilities to security@pepper.app

## 📈 Changelog

### v1.0.0 (2025-07-27)
- Initial public API release
- Core features: Auth, Profile, Discovery, Messaging
- Pepper economy system
- WebSocket real-time updates
- Push notification support

### Upcoming
- GraphQL API (Beta)
- Video profiles
- Group events
- Voice messages
- Advanced analytics

## 📜 License & Terms

By using the Pepper API, you agree to:
- [Terms of Service](https://pepper.app/terms)
- [Privacy Policy](https://pepper.app/privacy)
- [API Terms](https://pepper.app/api-terms)

---

Built with ❤️ by the Pepper Team