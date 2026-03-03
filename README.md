# Social Media Microservices Platform

A production-ready social media platform built with microservices architecture, featuring real-time updates, cloud storage, and comprehensive DevOps practices.

## 🚀 Features

### Core Features
- **User Authentication**: JWT-based auth with refresh tokens
- **Post Management**: Create, read, update, delete posts
- **Social Interactions**: Like, comment, share, save posts
- **Real-time Notifications**: WebSocket for live updates
- **User Profiles**: Customizable profiles with avatars
- **Follow System**: Follow/unfollow users
- **Feed Algorithm**: Personalized content feed
- **Search**: Search users and posts

### Technical Features
- **Microservices Architecture**: Separate services for auth, posts, notifications
- **Database per Service**: MongoDB instances per service
- **Message Queue**: RabbitMQ for async communication
- **Caching**: Redis for session management and caching
- **Cloud Storage**: AWS S3 for image uploads
- **Real-time**: Socket.IO for WebSocket connections
- **API Gateway**: Nginx for routing and load balancing
- **Containerization**: Docker for consistent environments
- **Orchestration**: Kubernetes for container management
- **Infrastructure as Code**: Terraform for AWS provisioning
- **CI/CD**: GitHub Actions for automated deployment
- **Monitoring**: Prometheus + Grafana stack
- **Logging**: ELK Stack for centralized logging
- **Testing**: Unit and integration tests

## 🏗️ Architecture
┌─────────────┐ ┌──────────────┐ ┌─────────────┐
│ Frontend │────▶│ API Gateway │────▶│ Auth │
│ (React) │ │ (Nginx) │ │ Service │
└─────────────┘ └──────────────┘ └─────────────┘
│ │
▼ ▼
┌──────────────┐ ┌─────────────┐
│ Post │ │ DB │
│ Service │────▶│ (MongoDB) │
└──────────────┘ └─────────────┘
│
▼
┌──────────────┐ ┌─────────────┐
│ Notification │────▶│ RabbitMQ │
│ Service │ │ │
└──────────────┘ └─────────────┘
│
▼
┌──────────────┐
│ WebSocket │
│ Server │
└──────────────┘


## 📋 Prerequisites

- Docker and Docker Compose
- Node.js 18+
- AWS Account (for cloud deployment)
- kubectl (for Kubernetes)
- terraform (for AWS infrastructure)

## 🚀 Quick Start

### One Command to Start Everything

```bash
npm start