#!/bin/bash

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo -e "${GREEN}🚀 Deploying to AWS...${NC}"

# Check prerequisites
check_command() {
    if ! command -v $1 &> /dev/null; then
        echo -e "${RED}❌ $1 not found. Please install it.${NC}"
        exit 1
    fi
}

check_command aws
check_command terraform
check_command kubectl
check_command helm

# Check AWS credentials
echo -e "${YELLOW}➜ Checking AWS credentials...${NC}"
aws sts get-caller-identity &>/dev/null
if [ $? -ne 0 ]; then
    echo -e "${RED}❌ AWS credentials not configured. Run 'aws configure' first.${NC}"
    exit 1
fi
echo -e "${GREEN}✅ AWS credentials verified${NC}"

# Load environment variables
set -a
source .env 2>/dev/null || true
set +a

# Initialize Terraform
echo -e "${YELLOW}➜ Initializing Terraform...${NC}"
cd terraform
terraform init
if [ $? -ne 0 ]; then
    echo -e "${RED}❌ Terraform init failed${NC}"
    exit 1
fi
echo -e "${GREEN}✅ Terraform initialized${NC}"

# Plan Terraform deployment
echo -e "${YELLOW}➜ Planning infrastructure...${NC}"
terraform plan -out=tfplan
if [ $? -ne 0 ]; then
    echo -e "${RED}❌ Terraform plan failed${NC}"
    exit 1
fi
echo -e "${GREEN}✅ Terraform plan created${NC}"

# Apply Terraform
echo -e "${YELLOW}➜ Applying infrastructure changes...${NC}"
terraform apply tfplan
if [ $? -ne 0 ]; then
    echo -e "${RED}❌ Terraform apply failed${NC}"
    exit 1
fi
echo -e "${GREEN}✅ Infrastructure deployed${NC}"

# Get cluster credentials
echo -e "${YELLOW}➜ Getting EKS cluster credentials...${NC}"
aws eks update-kubeconfig --name social-media-prod --region us-east-1
if [ $? -ne 0 ]; then
    echo -e "${RED}❌ Failed to get cluster credentials${NC}"
    exit 1
fi
echo -e "${GREEN}✅ Cluster credentials obtained${NC}"

# Create namespace
echo -e "${YELLOW}➜ Creating namespace...${NC}"
kubectl create namespace social-media 2>/dev/null || true
echo -e "${GREEN}✅ Namespace ready${NC}"

# Create secrets
echo -e "${YELLOW}➜ Creating secrets...${NC}"
kubectl create secret generic app-secrets \
    --namespace social-media \
    --from-literal=jwt-secret=${JWT_SECRET} \
    --from-literal=jwt-refresh-secret=${JWT_REFRESH_SECRET} \
    --dry-run=client -o yaml | kubectl apply -f -

kubectl create secret generic aws-secrets \
    --namespace social-media \
    --from-literal=access-key-id=${AWS_ACCESS_KEY_ID} \
    --from-literal=secret-access-key=${AWS_SECRET_ACCESS_KEY} \
    --dry-run=client -o yaml | kubectl apply -f -
echo -e "${GREEN}✅ Secrets created${NC}"

# Deploy with Helm
echo -e "${YELLOW}➜ Deploying with Helm...${NC}"
cd ../helm
helm upgrade --install social-media ./social-media \
    --namespace social-media \
    --create-namespace \
    --values ./social-media/values-prod.yaml \
    --wait \
    --timeout 10m

if [ $? -ne 0 ]; then
    echo -e "${RED}❌ Helm deployment failed${NC}"
    exit 1
fi
echo -e "${GREEN}✅ Helm deployment successful${NC}"

# Wait for deployments
echo -e "${YELLOW}➜ Waiting for deployments to be ready...${NC}"
kubectl wait --for=condition=available --timeout=300s deployment --all -n social-media
echo -e "${GREEN}✅ All deployments ready${NC}"

# Get service endpoints
echo -e "${YELLOW}➜ Getting service endpoints...${NC}"
kubectl get ingress -n social-media

# Display information
echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}✅ Deployment Complete!${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""

# Get load balancer URL
LB_URL=$(kubectl get svc -n social-media api-gateway -o jsonpath='{.status.loadBalancer.ingress[0].hostname}' 2>/dev/null)

if [ ! -z "$LB_URL" ]; then
    echo -e "📱 Frontend URL: http://$LB_URL"
    echo -e "🔧 API Gateway URL: http://$LB_URL/api"
else
    echo -e "📱 Run 'kubectl get ingress -n social-media' to get the URL"
fi

echo ""
echo -e "${YELLOW}Useful commands:${NC}"
echo "  kubectl get pods -n social-media"
echo "  kubectl logs -f deployment/auth-service -n social-media"
echo "  kubectl port-forward service/api-gateway 8080:8080 -n social-media"
echo ""