.PHONY: help install dev test build deploy clean logs

help:
	@echo "Available commands:"
	@echo "  make install    - Install all dependencies"
	@echo "  make dev        - Start development environment"
	@echo "  make test       - Run tests"
	@echo "  make build      - Build Docker images"
	@echo "  make deploy     - Deploy to Kubernetes"
	@echo "  make clean      - Clean up resources"
	@echo "  make logs       - View logs"
	@echo "  make seed       - Seed database with sample data"

install:
	@echo "Installing dependencies..."
	@npm install
	@cd auth-service && npm install
	@cd post-service && npm install
	@cd notification-service && npm install
	@cd api-gateway && npm install
	@cd frontend && npm install

dev:
	@echo "Starting development environment..."
	@docker-compose up --build

test:
	@echo "Running tests..."
	@npm run test:unit
	@npm run test:integration

build:
	@echo "Building Docker images..."
	@docker-compose build

deploy:
	@echo "Deploying to Kubernetes..."
	@kubectl apply -f kubernetes/

clean:
	@echo "Cleaning up..."
	@docker-compose down -v
	@docker system prune -f
	@find . -name "node_modules" -type d -prune -exec rm -rf {} \;

logs:
	@echo "Viewing logs..."
	@docker-compose logs -f

seed:
	@echo "Seeding database..."
	@node scripts/seed-data.js

.PHONY: auth-service post-service notification-service
auth-service:
	@cd auth-service && npm run dev

post-service:
	@cd post-service && npm run dev

notification-service:
	@cd notification-service && npm run dev

frontend:
	@cd frontend && npm start