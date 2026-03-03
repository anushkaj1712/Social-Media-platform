#!/bin/bash

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo -e "${GREEN}🚀 Setting up Kubernetes environment...${NC}"

# Check prerequisites
if ! command -v kubectl &> /dev/null; then
    echo -e "${RED}❌ kubectl not found. Please install it.${NC}"
    exit 1
fi

if ! command -v helm &> /dev/null; then
    echo -e "${RED}❌ helm not found. Please install it.${NC}"
    exit 1
fi

# Create namespace
echo -e "${YELLOW}➜ Creating namespace...${NC}"
kubectl create namespace social-media 2>/dev/null || true
echo -e "${GREEN}✅ Namespace created${NC}"

# Create secrets
echo -e "${YELLOW}➜ Creating secrets...${NC}"

# Generate random passwords if not provided
JWT_SECRET=${JWT_SECRET:-$(openssl rand -base64 32)}
JWT_REFRESH_SECRET=${JWT_REFRESH_SECRET:-$(openssl rand -base64 32)}
RABBITMQ_PASSWORD=${RABBITMQ_PASSWORD:-$(openssl rand -base64 16)}
REDIS_PASSWORD=${REDIS_PASSWORD:-$(openssl rand -base64 16)}
MONGO_PASSWORD=${MONGO_PASSWORD:-$(openssl rand -base64 16)}

kubectl create secret generic app-secrets \
    --namespace social-media \
    --from-literal=jwt-secret=$JWT_SECRET \
    --from-literal=jwt-refresh-secret=$JWT_REFRESH_SECRET \
    --from-literal=rabbitmq-password=$RABBITMQ_PASSWORD \
    --from-literal=redis-password=$REDIS_PASSWORD \
    --from-literal=mongodb-password=$MONGO_PASSWORD \
    --dry-run=client -o yaml | kubectl apply -f -

echo -e "${GREEN}✅ Secrets created${NC}"

# Create configmap
echo -e "${YELLOW}➜ Creating configmap...${NC}"
kubectl create configmap app-config \
    --namespace social-media \
    --from-literal=NODE_ENV=production \
    --from-literal=AUTH_SERVICE_URL=http://auth-service:5001 \
    --from-literal=POST_SERVICE_URL=http://post-service:5002 \
    --from-literal=NOTIFICATION_SERVICE_URL=http://notification-service:5003 \
    --from-literal=RABBITMQ_URL=amqp://guest:$RABBITMQ_PASSWORD@rabbitmq:5672 \
    --from-literal=REDIS_URL=redis://:$REDIS_PASSWORD@redis:6379 \
    --from-literal=AWS_REGION=us-east-1 \
    --from-literal=S3_BUCKET_NAME=social-media-uploads-prod \
    --from-literal=FRONTEND_URL=https://app.socialmedia.com \
    --from-literal=AUTH_MONGODB_URI=mongodb://admin:$MONGO_PASSWORD@auth-mongodb:27017/auth?authSource=admin \
    --from-literal=POST_MONGODB_URI=mongodb://admin:$MONGO_PASSWORD@post-mongodb:27017/posts?authSource=admin \
    --from-literal=NOTIFICATION_MONGODB_URI=mongodb://admin:$MONGO_PASSWORD@notification-mongodb:27017/notifications?authSource=admin \
    --dry-run=client -o yaml | kubectl apply -f -

echo -e "${GREEN}✅ Configmap created${NC}"

# Deploy MongoDB
echo -e "${YELLOW}➜ Deploying MongoDB...${NC}"
kubectl apply -f kubernetes/mongodb.yaml -n social-media
echo -e "${GREEN}✅ MongoDB deployed${NC}"

# Deploy Redis
echo -e "${YELLOW}➜ Deploying Redis...${NC}"
kubectl apply -f kubernetes/redis.yaml -n social-media
echo -e "${GREEN}✅ Redis deployed${NC}"

# Deploy RabbitMQ
echo -e "${YELLOW}➜ Deploying RabbitMQ...${NC}"
kubectl apply -f kubernetes/rabbitmq.yaml -n social-media
echo -e "${GREEN}✅ RabbitMQ deployed${NC}"

# Wait for statefulsets
echo -e "${YELLOW}➜ Waiting for statefulsets to be ready...${NC}"
kubectl rollout status statefulset/auth-mongodb -n social-media --timeout=300s
kubectl rollout status statefulset/post-mongodb -n social-media --timeout=300s
kubectl rollout status statefulset/notification-mongodb -n social-media --timeout=300s
kubectl rollout status statefulset/redis -n social-media --timeout=300s
kubectl rollout status statefulset/rabbitmq -n social-media --timeout=300s

# Deploy microservices
echo -e "${YELLOW}➜ Deploying microservices...${NC}"
kubectl apply -f kubernetes/auth-service.yaml -n social-media
kubectl apply -f kubernetes/post-service.yaml -n social-media
kubectl apply -f kubernetes/notification-service.yaml -n social-media
kubectl apply -f kubernetes/api-gateway.yaml -n social-media
kubectl apply -f kubernetes/frontend.yaml -n social-media

# Wait for deployments
echo -e "${YELLOW}➜ Waiting for deployments to be ready...${NC}"
kubectl rollout status deployment/auth-service -n social-media --timeout=300s
kubectl rollout status deployment/post-service -n social-media --timeout=300s
kubectl rollout status deployment/notification-service -n social-media --timeout=300s
kubectl rollout status deployment/api-gateway -n social-media --timeout=300s
kubectl rollout status deployment/frontend -n social-media --timeout=300s

# Deploy HPA
echo -e "${YELLOW}➜ Deploying HorizontalPodAutoscalers...${NC}"
kubectl apply -f kubernetes/hpa.yaml -n social-media

# Deploy ingress
echo -e "${YELLOW}➜ Deploying ingress...${NC}"
kubectl apply -f kubernetes/ingress.yaml -n social-media

# Get status
echo -e "${GREEN}✅ Deployment complete!${NC}"
echo ""
echo -e "${GREEN}=== Resources ===${NC}"
kubectl get all -n social-media

echo ""
echo -e "${GREEN}=== Secrets (base64 encoded) ===${NC}"
echo "JWT_SECRET: $JWT_SECRET"
echo "JWT_REFRESH_SECRET: $JWT_REFRESH_SECRET"
echo "RABBITMQ_PASSWORD: $RABBITMQ_PASSWORD"
echo "REDIS_PASSWORD: $REDIS_PASSWORD"
echo "MONGO_PASSWORD: $MONGO_PASSWORD"

echo ""
echo -e "${YELLOW}To get ingress URL:${NC}"
echo "kubectl get ingress -n social-media"