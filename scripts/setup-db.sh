#!/bin/bash

# Colors for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

echo -e "${YELLOW}Setting up Pepper database...${NC}"

# Check if PostgreSQL is running
if ! pg_isready -h localhost -p 5432 > /dev/null 2>&1; then
    echo -e "${RED}PostgreSQL is not running. Please start PostgreSQL first.${NC}"
    echo "You can use: docker-compose up -d postgres"
    exit 1
fi

# Create database if it doesn't exist
echo -e "${GREEN}Creating database...${NC}"
createdb -h localhost -p 5432 -U postgres pepper 2>/dev/null || echo "Database already exists"

# Run migrations
echo -e "${GREEN}Running migrations...${NC}"
for migration in packages/api/migrations/*.sql; do
    echo "Running: $migration"
    psql -h localhost -p 5432 -U postgres -d pepper -f "$migration"
done

echo -e "${GREEN}Database setup complete!${NC}"