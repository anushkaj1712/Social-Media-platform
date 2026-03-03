#!/bin/bash

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}========================================${NC}"
echo -e "${GREEN}🚀 Starting Social Media Microservices Platform${NC}"
echo -e "${BLUE}========================================${NC}"

# Function to check if a command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Function to print status
print_status() {
    echo -e "${YELLOW}➜ $1${NC}"
}

print_success() {
    echo -e "${GREEN}✅ $1${NC}"
}

print_error() {
    echo -e "${RED}❌ $1${NC}"
}

# Check prerequisites
print_status "Checking prerequisites..."

# Check Docker
if ! command_exists docker; then
    print_error "Docker is not installed. Please install Docker Desktop from https://www.docker.com/products/docker-desktop"
    exit 1
fi
print_success "Docker installed"

# Check Docker Compose
if ! command_exists docker-compose; then
    print_error "Docker Compose is not installed"
    exit 1
fi
print_success "Docker Compose installed"

# Check Node.js
if ! command_exists node; then
    print_error "Node.js is not installed. Please install Node.js from https://nodejs.org"
    exit 1
fi
print_success "Node.js $(node --version) installed"

# Check npm
if ! command_exists npm; then
    print_error "npm is not installed"
    exit 1
fi
print_success "npm $(npm --version) installed"

# Create .env file if it doesn't exist
print_status "Setting up environment variables..."
if [ ! -f .env ]; then
    cp .env.example .env
    print_success "Created .env file from template"
else
    print_success ".env file already exists"
fi

# Load environment variables
set -a
source .env 2>/dev/null || true
set +a

# Install dependencies
print_status "Installing dependencies..."

# Install root dependencies
npm install

# Install service dependencies
for service in auth-service post-service notification-service api-gateway frontend; do
    if [ -d "$service" ]; then
        print_status "Installing dependencies for $service..."
        cd "$service" && npm install && cd ..
        if [ $? -eq 0 ]; then
            print_success "$service dependencies installed"
        else
            print_error "Failed to install $service dependencies"
            exit 1
        fi
    fi
done

# Check if ports are available
print_status "Checking port availability..."
ports=(3001 8080 5001 5002 5003 5004 5672 15672 27017 27018 27019)
for port in "${ports[@]}"; do
    if lsof -Pi :$port -sTCP:LISTEN -t >/dev/null ; then
        print_error "Port $port is already in use. Please free it and try again."
        exit 1
    fi
done
print_success "All ports are available"

# Stop any existing containers
print_status "Stopping any existing containers..."
docker-compose down 2>/dev/null

# Build and start containers
print_status "Building and starting Docker containers..."
docker-compose up --build -d

if [ $? -ne 0 ]; then
    print_error "Failed to start Docker containers"
    exit 1
fi
print_success "Docker containers started"

# Wait for services to be ready
print_status "Waiting for services to be ready (this may take a moment)..."

# Function to check service health
check_service() {
    local service=$1
    local port=$2
    local max_attempts=30
    local attempt=1
    
    while [ $attempt -le $max_attempts ]; do
        if curl -s "http://localhost:$port/health" >/dev/null 2>&1; then
            return 0
        fi
        echo -n "."
        sleep 2
        ((attempt++))
    done
    return 1
}

# Check each service
services=("auth-service:5001" "post-service:5002" "notification-service:5003" "api-gateway:8080" "frontend:3001")
for service in "${services[@]}"; do
    IFS=':' read -r name port <<< "$service"
    echo -n "Checking $name on port $port"
    if check_service "$name" "$port"; then
        echo -e " ${GREEN}✅${NC}"
    else
        echo -e " ${RED}❌${NC}"
        print_error "$name failed to start"
    fi
done

# Initialize databases
print_status "Initializing databases..."
node scripts/init-db.js
if [ $? -eq 0 ]; then
    print_success "Databases initialized"
else
    print_error "Failed to initialize databases"
fi

# Seed sample data (optional)
if [ "$SEED_DATA" = "true" ]; then
    print_status "Seeding sample data..."
    node scripts/seed-data.js
    if [ $? -eq 0 ]; then
        print_success "Sample data seeded"
    else
        print_error "Failed to seed data"
    fi
fi

# Display service information
echo ""
echo -e "${BLUE}========================================${NC}"
echo -e "${GREEN}✅ Social Media Platform is running!${NC}"
echo -e "${BLUE}========================================${NC}"
echo ""

echo -e "${GREEN}📱 Frontend:${NC}"
echo "   • URL: http://localhost:3001"
echo "   • Test User: test@example.com / password123"
echo ""

echo -e "${GREEN}🔧 Backend Services:${NC}"
echo "   • API Gateway: http://localhost:8080"
echo "   • Auth Service: http://localhost:5001"
echo "   • Post Service: http://localhost:5002"
echo "   • Notification Service: http://localhost:5003"
echo "   • WebSocket: ws://localhost:5004"
echo ""

echo -e "${GREEN}📊 Management Interfaces:${NC}"
echo "   • RabbitMQ: http://localhost:15672 (guest/guest)"
echo "   • MongoDB Auth: mongodb://localhost:27017"
echo "   • MongoDB Posts: mongodb://localhost:27018"
echo "   • MongoDB Notifications: mongodb://localhost:27019"
echo ""

echo -e "${GREEN}📝 Useful Commands:${NC}"
echo "   • View logs: npm run docker:logs"
echo "   • Stop services: npm run docker:down"
echo "   • Restart services: npm run docker:up"
echo "   • Clean everything: npm run docker:clean"
echo "   • Deploy to K8s: npm run k8s:deploy"
echo "   • Deploy to AWS: npm run terraform:apply"
echo "   • Start ELK stack: npm run elk:up"
echo ""

echo -e "${YELLOW}⚠️  Note: It may take a few moments for all services to fully initialize${NC}"
echo -e "${BLUE}========================================${NC}"