const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const amqp = require('amqplib');
const jwt = require('jsonwebtoken');
const redis = require('redis');
const winston = require('winston');
require('dotenv').config();

const postRoutes = require('./routes/postRoutes');

const app = express();
const PORT = process.env.PORT || 5002;

// Logger configuration
const logger = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
  transports: [
    new winston.transports.File({ filename: 'error.log', level: 'error' }),
    new winston.transports.File({ filename: 'combined.log' }),
    new winston.transports.Console({ format: winston.format.simple() })
  ]
});

// Middleware
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3001',
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging
app.use((req, res, next) => {
  logger.info(`${req.method} ${req.url}`);
  next();
});

// Connect to MongoDB
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27018/posts', {
  useNewUrlParser: true,
  useUnifiedTopology: true
})
.then(() => {
  logger.info('✅ Post MongoDB connected');
  console.log('✅ Post MongoDB connected');
})
.catch(err => {
  logger.error('❌ MongoDB connection error:', err);
  console.error('❌ MongoDB connection error:', err);
  process.exit(1);
});

// Connect to Redis for caching
const redisClient = redis.createClient({
  url: process.env.REDIS_URL || 'redis://localhost:6379'
});

redisClient.on('error', (err) => {
  logger.error('Redis Client Error:', err);
  console.error('Redis Client Error:', err);
});

redisClient.connect().then(() => {
  logger.info('✅ Redis connected');
  console.log('✅ Redis connected');
});

// Connect to RabbitMQ
let channel;
async function connectRabbitMQ() {
  try {
    const connection = await amqp.connect(process.env.RABBITMQ_URL || 'amqp://localhost:5672');
    channel = await connection.createChannel();
    
    // Assert queues
    await channel.assertQueue('post_events');
    await channel.assertQueue('notification_events');
    
    logger.info('✅ Connected to RabbitMQ');
    console.log('✅ Connected to RabbitMQ');
    
    return channel;
  } catch (error) {
    logger.error('❌ RabbitMQ connection error:', error);
    console.error('❌ RabbitMQ connection error:', error);
    setTimeout(connectRabbitMQ, 5000);
  }
}
connectRabbitMQ();

// Make redis and rabbitmq available to routes
app.locals.redis = redisClient;
app.locals.channel = channel;
app.locals.logger = logger;

// Routes
app.use('/api/posts', postRoutes);

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({ 
    status: 'OK', 
    service: 'post-service',
    timestamp: new Date().toISOString(),
    connections: {
      mongodb: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
      redis: redisClient.isReady ? 'connected' : 'disconnected',
      rabbitmq: channel ? 'connected' : 'disconnected'
    }
  });
});

// Metrics endpoint
app.get('/metrics', (req, res) => {
  res.json({
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    cpu: process.cpuUsage()
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Error handling middleware
app.use((err, req, res, next) => {
  logger.error('Server error:', err.stack);
  console.error('Server error:', err.stack);
  res.status(500).json({ error: 'Something went wrong!' });
});

// Start server
const server = app.listen(PORT, () => {
  logger.info(`📝 Post service running on port ${PORT}`);
  console.log(`📝 Post service running on port ${PORT}`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down gracefully');
  server.close(() => {
    mongoose.connection.close();
    redisClient.quit();
    if (channel) channel.close();
    process.exit(0);
  });
});

module.exports = { app, server, redisClient, channel, logger };