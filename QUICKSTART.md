# Pepper Quick Start Guide

## Prerequisites

- Node.js 18+
- Docker & Docker Compose
- npm 9+

## Local Development Setup

### 1. Clone and Install

```bash
git clone <repository-url>
cd pepper
npm install
```

### 2. Start Services

```bash
# Start PostgreSQL and Redis
docker-compose up -d postgres redis

# Wait for services to be healthy
docker-compose ps

# Run database migrations
./scripts/setup-db.sh
```

### 3. Configure Environment

```bash
cp packages/api/.env.example packages/api/.env
# Edit .env file with your settings
```

### 4. Start Development Server

```bash
npm run dev
```

The API will be available at http://localhost:3000

## Testing the API

### 1. Health Check

```bash
curl http://localhost:3000/health
```

### 2. Register a New User

```bash
# Request OTP
curl -X POST http://localhost:3000/api/v1/auth/request-otp \
  -H "Content-Type: application/json" \
  -d '{"identifier": "+1234567890", "type": "phone"}'

# Note the sessionId and check console for OTP (in development)

# Verify OTP
curl -X POST http://localhost:3000/api/v1/auth/verify-otp \
  -H "Content-Type: application/json" \
  -d '{"sessionId": "<session-id>", "otp": "<otp-code>"}'

# Complete registration (for new users)
curl -X POST http://localhost:3000/api/v1/auth/complete-registration \
  -H "Content-Type: application/json" \
  -d '{
    "registrationToken": "<registration-token>",
    "username": "testuser",
    "dateOfBirth": "2000-01-01"
  }'
```

### 3. Use Authenticated Endpoints

```bash
# Get daily tasks
curl http://localhost:3000/api/v1/tasks/daily \
  -H "Authorization: Bearer <jwt-token>"

# Get profile
curl http://localhost:3000/api/v1/profile \
  -H "Authorization: Bearer <jwt-token>"
```

## Running Tests

```bash
# Run all tests
npm test

# Run tests in watch mode
npm test -- --watch

# Run tests with coverage
npm test -- --coverage
```

## Building for Production

```bash
# Build all packages
npm run build

# Build Docker image
docker build -f Dockerfile.api -t pepper-api:latest .

# Run production container
docker run -p 3000:3000 \
  -e NODE_ENV=production \
  -e DB_HOST=your-db-host \
  -e REDIS_HOST=your-redis-host \
  pepper-api:latest
```

## Troubleshooting

### Database Connection Issues

- Ensure PostgreSQL is running: `docker-compose ps`
- Check logs: `docker-compose logs postgres`
- Verify connection: `psql -h localhost -U postgres -d pepper`

### Redis Connection Issues

- Check Redis is running: `docker-compose ps`
- Test connection: `redis-cli ping`

### Port Already in Use

- Change the port in `.env` file
- Or stop the conflicting service: `lsof -i :3000`

## Next Steps

1. Complete the dating intent quiz
2. Set up your profile
3. Start earning peppers through daily tasks
4. Follow other users to build your dating pool
5. Get matched when they follow you back!

For full API documentation, see [API.md](./API.md)
