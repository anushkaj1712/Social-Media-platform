const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const mongoose = require('mongoose');
const cors = require('cors');
const amqp = require('amqplib');
const redis = require('redis');
const winston = require('winston');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const notificationRoutes = require('./routes/notificationRoutes');

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 5003;
const WS_PORT = process.env.WS_PORT || 5004;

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

// Request logging
app.use((req, res, next) => {
  logger.info(`${req.method} ${req.url}`);
  next();
});

// Connect to MongoDB
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27019/notifications', {
  useNewUrlParser: true,
  useUnifiedTopology: true
})
.then(() => {
  logger.info('✅ Notification MongoDB connected');
  console.log('✅ Notification MongoDB connected');
})
.catch(err => {
  logger.error('❌ MongoDB connection error:', err);
  console.error('❌ MongoDB connection error:', err);
  process.exit(1);
});

// Connect to Redis for online users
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

// Socket.IO setup
const io = new Server(server, {
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:3001',
    credentials: true,
    methods: ['GET', 'POST']
  },
  transports: ['websocket', 'polling']
});

// Socket.IO authentication middleware
io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth.token || socket.handshake.headers.authorization;
    
    if (!token) {
      return next(new Error('Authentication required'));
    }

    const actualToken = token.replace('Bearer ', '');
    const decoded = jwt.verify(actualToken, process.env.JWT_SECRET);
    
    socket.userId = decoded.userId;
    socket.username = decoded.username;
    
    next();
  } catch (error) {
    next(new Error('Invalid token'));
  }
});

// Socket.IO connection handling
io.on('connection', (socket) => {
  logger.info(`🔌 User connected: ${socket.userId}`);
  console.log(`🔌 User connected: ${socket.userId}`);

  // Join user to their room
  socket.join(`user:${socket.userId}`);
  
  // Update online status in Redis
  redisClient.set(`online:${socket.userId}`, 'true', {
    EX: 300 // 5 minutes
  });

  // Broadcast online status to followers
  socket.broadcast.emit('user:online', { 
    userId: socket.userId,
    username: socket.username 
  });

  // Handle joining rooms (for following updates)
  socket.on('follow:user', (targetUserId) => {
    socket.join(`user:${targetUserId}:followers`);
  });

  socket.on('unfollow:user', (targetUserId) => {
    socket.leave(`user:${targetUserId}:followers`);
  });

  // Handle typing events
  socket.on('typing:start', (data) => {
    socket.to(`user:${data.targetUserId}`).emit('typing:start', {
      userId: socket.userId,
      username: socket.username
    });
  });

  socket.on('typing:stop', (data) => {
    socket.to(`user:${data.targetUserId}`).emit('typing:stop', {
      userId: socket.userId
    });
  });

  // Handle read receipts
  socket.on('notification:read', async (data) => {
    try {
      const Notification = require('./models/Notification');
      await Notification.markAsRead(data.notificationId);
      
      socket.emit('notification:readConfirmed', {
        notificationId: data.notificationId
      });
    } catch (error) {
      logger.error('Error marking notification as read:', error);
    }
  });

  socket.on('notifications:readAll', async () => {
    try {
      const Notification = require('./models/Notification');
      await Notification.markAllAsRead(socket.userId);
      
      socket.emit('notifications:allRead');
    } catch (error) {
      logger.error('Error marking all notifications as read:', error);
    }
  });

  // Handle disconnect
  socket.on('disconnect', async () => {
    logger.info(`🔌 User disconnected: ${socket.userId}`);
    console.log(`🔌 User disconnected: ${socket.userId}`);
    
    await redisClient.del(`online:${socket.userId}`);
    
    // Broadcast offline status
    socket.broadcast.emit('user:offline', { 
      userId: socket.userId 
    });
  });
});

// Connect to RabbitMQ
let channel;
async function connectRabbitMQ() {
  try {
    const connection = await amqp.connect(process.env.RABBITMQ_URL || 'amqp://localhost:5672');
    channel = await connection.createChannel();
    
    // Assert queues
    await channel.assertQueue('notification_events');
    await channel.assertQueue('user_events');
    await channel.assertQueue('post_events');
    
    // Consume events
    channel.consume('notification_events', async (msg) => {
      if (msg !== null) {
        try {
          const event = JSON.parse(msg.content.toString());
          await handleNotificationEvent(event, io, redisClient);
          channel.ack(msg);
        } catch (error) {
          logger.error('Error processing notification event:', error);
          channel.nack(msg);
        }
      }
    });
    
    channel.consume('user_events', async (msg) => {
      if (msg !== null) {
        try {
          const event = JSON.parse(msg.content.toString());
          await handleUserEvent(event, io, redisClient);
          channel.ack(msg);
        } catch (error) {
          logger.error('Error processing user event:', error);
          channel.nack(msg);
        }
      }
    });
    
    channel.consume('post_events', async (msg) => {
      if (msg !== null) {
        try {
          const event = JSON.parse(msg.content.toString());
          await handlePostEvent(event, io, redisClient);
          channel.ack(msg);
        } catch (error) {
          logger.error('Error processing post event:', error);
          channel.nack(msg);
        }
      }
    });
    
    logger.info('✅ Connected to RabbitMQ');
    console.log('✅ Connected to RabbitMQ');
    
    return channel;
  } catch (error) {
    logger.error('❌ RabbitMQ connection error:', error);
    console.error('❌ RabbitMQ connection error:', error);
    setTimeout(connectRabbitMQ, 5000);
  }
}

// Event handlers
const Notification = require('./models/Notification');

async function handleNotificationEvent(event, io, redisClient) {
  logger.info(`📨 Processing notification event: ${event.event}`);

  switch (event.event) {
    case 'post.liked':
      await createAndSendNotification({
        userId: event.data.postOwnerId,
        type: 'like',
        actorId: event.data.likedByUserId,
        actorUsername: event.data.likedByUsername,
        targetId: event.data.postId,
        targetType: 'post',
        content: `${event.data.likedByUsername} liked your post`,
        metadata: event.data
      }, io, redisClient);
      break;

    case 'post.commented':
      await createAndSendNotification({
        userId: event.data.postOwnerId,
        type: 'comment',
        actorId: event.data.commentByUserId,
        actorUsername: event.data.commentByUsername,
        targetId: event.data.postId,
        targetType: 'post',
        content: `${event.data.commentByUsername} commented: "${event.data.commentContent}"`,
        metadata: event.data
      }, io, redisClient);
      break;

    case 'user.followed':
      await createAndSendNotification({
        userId: event.data.followingId,
        type: 'follow',
        actorId: event.data.followerId,
        actorUsername: event.data.followerUsername,
        targetId: event.data.followerId,
        targetType: 'user',
        content: `${event.data.followerUsername} started following you`,
        metadata: event.data
      }, io, redisClient);
      break;

    default:
      logger.info('Unknown notification event:', event.event);
  }
}

async function handleUserEvent(event, io, redisClient) {
  logger.info(`👤 Processing user event: ${event.event}`);

  switch (event.event) {
    case 'user.login':
      // Broadcast online status
      io.emit('user:online', {
        userId: event.data.userId,
        timestamp: event.data.timestamp
      });
      break;

    case 'user.logout':
      // Broadcast offline status
      io.emit('user:offline', {
        userId: event.data.userId,
        timestamp: event.data.timestamp
      });
      break;

    default:
      logger.info('Unknown user event:', event.event);
  }
}

async function handlePostEvent(event, io, redisClient) {
  logger.info(`📝 Processing post event: ${event.event}`);

  switch (event.event) {
    case 'post.created':
      // Broadcast to followers (in production, you'd fetch followers list)
      io.emit('new-post', event.data);
      break;

    case 'post.deleted':
      io.emit('post:deleted', {
        postId: event.data.postId,
        userId: event.data.userId
      });
      break;

    default:
      logger.info('Unknown post event:', event.event);
  }
}

async function createAndSendNotification(notificationData, io, redisClient) {
  try {
    // Check if user is online
    const isOnline = await redisClient.get(`online:${notificationData.userId}`);

    // Create notification in database
    const notification = new Notification({
      userId: notificationData.userId,
      type: notificationData.type,
      actorId: notificationData.actorId,
      actorUsername: notificationData.actorUsername,
      targetId: notificationData.targetId,
      targetType: notificationData.targetType,
      content: notificationData.content,
      metadata: notificationData.metadata
    });

    await notification.save();

    // Send real-time notification if user is online
    if (isOnline) {
      io.to(`user:${notificationData.userId}`).emit('notification', {
        id: notification._id,
        type: notification.type,
        actor: {
          id: notification.actorId,
          username: notification.actorUsername,
          avatar: notificationData.metadata?.actorAvatar
        },
        targetId: notification.targetId,
        content: notification.content,
        timestamp: notification.createdAt,
        metadata: notification.metadata
      });
    }

    // Also send push notification if user has push tokens
    // await sendPushNotification(notification);

  } catch (error) {
    logger.error('Error creating notification:', error);
  }
}

// Make redis, io, and channel available to routes
app.locals.redis = redisClient;
app.locals.io = io;
app.locals.channel = channel;
app.locals.logger = logger;

// Routes
app.use('/api/notifications', notificationRoutes);

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({ 
    status: 'OK', 
    service: 'notification-service',
    connections: {
      mongodb: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
      redis: redisClient.isReady ? 'connected' : 'disconnected',
      rabbitmq: channel ? 'connected' : 'disconnected',
      websocket: io.engine.clientsCount
    },
    timestamp: new Date().toISOString()
  });
});

// Metrics endpoint
app.get('/metrics', (req, res) => {
  res.json({
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    cpu: process.cpuUsage(),
    websocket: {
      connectedClients: io.engine.clientsCount,
      rooms: io.sockets.adapter.rooms.size
    }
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

// Start HTTP server
app.listen(PORT, () => {
  logger.info(`🔔 Notification service running on port ${PORT}`);
  console.log(`🔔 Notification service running on port ${PORT}`);
});

// Start WebSocket server
server.listen(WS_PORT, () => {
  logger.info(`🔌 WebSocket server running on port ${WS_PORT}`);
  console.log(`🔌 WebSocket server running on port ${WS_PORT}`);
});

// Connect to RabbitMQ
connectRabbitMQ();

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

module.exports = { app, server, io, redisClient, channel, logger };