# Pepper API

The backend API service for the Pepper dating app, built with Node.js, Fastify, and PostgreSQL.

## Features

- **Authentication**: OTP-based login via SMS/email
- **Dating Intent**: Personality quiz and type assignment
- **Social Features**: Follow/unfollow, automatic matching
- **Messaging**: Real-time chat with WebSocket support
- **Pepper Economy**: Virtual currency system with daily tasks
- **Discovery Engine**: Location-based matching algorithm
- **Pepper+ Subscription**: Premium features with IAP
- **Trust & Safety**: ID verification, photo moderation, review system
- **Performance**: Redis caching, optimized queries
- **Production Ready**: Docker support, monitoring, security hardening

## Prerequisites

- Node.js 20+
- PostgreSQL 14+
- Redis 6+
- Docker & Docker Compose (optional)

## Quick Start

### Development Setup

1. Install dependencies:
```bash
npm install
```

2. Set up environment variables:
```bash
cp .env.example .env
# Edit .env with your configuration
```

3. Run database migrations:
```bash
npm run migrate:up
```

4. Start development server:
```bash
npm run dev
```

The API will be available at http://localhost:3000

### Docker Setup

1. Build and run with Docker Compose:
```bash
docker-compose up -d
```

2. Run migrations:
```bash
docker-compose exec api npm run migrate:up
```

## Project Structure

```
src/
├── app.ts              # Fastify app configuration
├── server.ts           # Server entry point
├── db/                 # Database layer
│   ├── index.ts        # Kysely instance
│   ├── types.ts        # Generated DB types
│   └── migrations/     # SQL migrations
├── services/           # Business logic
│   ├── auth.service.ts
│   ├── profile.service.ts
│   ├── matching.service.ts
│   └── ...
├── routes/             # HTTP endpoints
│   ├── auth.ts
│   ├── profile.ts
│   ├── messages.ts
│   └── ...
├── plugins/            # Fastify plugins
│   ├── jwt.ts
│   ├── websocket.ts
│   ├── rate-limiter.ts
│   └── ...
└── jobs/               # Background jobs
    └── index.ts
```

## Available Scripts

- `npm run dev` - Start development server with hot reload
- `npm run build` - Build for production
- `npm start` - Start production server
- `npm test` - Run tests
- `npm run typecheck` - Type checking
- `npm run lint` - Lint code
- `npm run migrate:up` - Run database migrations
- `npm run migrate:down` - Rollback last migration
- `npm run migrate:status` - Check migration status
- `npm run docker:build` - Build Docker image
- `npm run docker:run` - Run Docker container

## API Documentation

See [API_DOCUMENTATION.md](./API_DOCUMENTATION.md) for comprehensive API documentation including:
- Authentication flow
- All endpoints with request/response examples
- WebSocket events
- Rate limiting policies
- Error codes

## Database Migrations

Migrations are managed using Kysely:

```bash
# Run all pending migrations
npm run migrate:up

# Rollback last migration
npm run migrate:down

# Check migration status
npm run migrate:status
```

## Testing

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run integration tests only
npm run test:integration
```

## Production Deployment

### Using Docker

1. Build production image:
```bash
docker build -t pepper-api .
```

2. Run with environment variables:
```bash
docker run -p 3000:3000 --env-file .env.prod pepper-api
```

### Using Docker Compose

```bash
docker-compose -f docker-compose.prod.yml up -d
```

### Environment Variables

Key environment variables for production:

- `NODE_ENV=production`
- `DATABASE_URL` - PostgreSQL connection string
- `REDIS_URL` - Redis connection string
- `JWT_SECRET` - Secret for JWT signing
- `TWILIO_*` - Twilio credentials for SMS
- `AWS_*` - AWS credentials for S3, Rekognition
- `APPLE_*` - Apple IAP configuration
- `GOOGLE_*` - Google IAP configuration

See `.env.example` for complete list.

## Monitoring

The API exposes metrics and health endpoints:

- `/metrics` - Prometheus metrics
- `/health` - Health check with subsystem status

## Security

- HTTPS only in production
- Security headers (HSTS, CSP, etc.)
- Input sanitization
- Rate limiting
- IP blocking for suspicious activity
- Request ID tracking
- Encryption utilities for sensitive data

## API Versioning

The API supports multiple versioning methods:

1. Accept header: `Accept: application/vnd.pepper.v1.0.0+json`
2. Custom header: `X-API-Version: 1.0.0`
3. URL path: `/v1/endpoint`

See [API_VERSIONING.md](./API_VERSIONING.md) for details.

## Contributing

1. Follow the guidelines in [CLAUDE.md](../../CLAUDE.md)
2. Write tests for new features
3. Ensure all tests pass
4. Run linting and type checking
5. Update documentation as needed

## License

Proprietary - All rights reserved