# Pepper - Interactive Dating Platform

Pepper is a gamified dating platform that emphasizes intentional connections through mutual interest, verified interactions, and positive reinforcement.

## 🌶️ Key Features

- **Dating Intent Framework**: Quiz-driven profiling to match users by dating style
- **Mutual Match Logic**: Users build their "Dating Pool" through following
- **Pepper Economy**: Earn virtual currency through engagement
- **Trust & Safety**: ID verification, review system, and moderation
- **Social Sharing**: QR codes and deep links for cross-platform growth

## 🚀 Quick Start

### Prerequisites

- Node.js 18+
- PostgreSQL 14+
- npm 9+

### Setup

1. Clone the repository
2. Install dependencies:

   ```bash
   npm install
   ```

3. Set up environment variables:

   ```bash
   cp packages/api/.env.example packages/api/.env
   ```

4. Set up the database:

   ```bash
   createdb pepper
   psql pepper < packages/api/migrations/001_initial_schema.sql
   ```

5. Start development servers:
   ```bash
   npm run dev
   ```

## 📁 Project Structure

```
pepper/
├── packages/
│   ├── api/          # Fastify backend API
│   ├── mobile/       # React Native mobile app
│   ├── shared/       # Shared types and utilities
│   └── api-types/    # API contract types
├── turbo.json        # Turborepo configuration
└── package.json      # Root package.json
```

## 🛠️ Tech Stack

- **Backend**: Fastify, PostgreSQL, Kysely, Redis
- **Mobile**: React Native, Expo
- **Authentication**: JWT, Twilio (SMS), Email OTP
- **Monorepo**: Turborepo
- **Type Safety**: TypeScript, Zod

## 📝 Development

### Available Scripts

- `npm run dev` - Start all packages in development mode
- `npm run build` - Build all packages
- `npm run test` - Run tests
- `npm run lint` - Lint all packages
- `npm run typecheck` - Type check all packages

### Database Migrations

Migrations are located in `packages/api/migrations/`. Run them in order:

```bash
psql pepper < packages/api/migrations/001_initial_schema.sql
```

## 🔒 Security

- All user passwords are hashed with bcrypt
- JWT tokens for authentication
- Rate limiting on all endpoints
- Input validation with Zod schemas
- ID verification for user safety

## 📄 License

Private and confidential.
