const mongoose = require('mongoose');

// Notification Schema
const notificationSchema = new mongoose.Schema({
  userId: {
    type: String,
    required: true,
    index: true
  },
  type: {
    type: String,
    enum: ['like', 'comment', 'follow', 'mention', 'post'],
    required: true
  },
  actorId: String,
  actorUsername: String,
  actorAvatar: String,
  targetId: String,
  targetType: String,
  content: String,
  read: {
    type: Boolean,
    default: false
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

const Notification = mongoose.model('Notification', notificationSchema);

class NotificationHandler {
  // Handle incoming events from RabbitMQ
  async handleEvent(event, io, redisClient) {
    console.log('📨 Processing event:', event.event);

    switch (event.event) {
      case 'post.liked':
        await this.handlePostLiked(event.data, io, redisClient);
        break;
      case 'post.commented':
        await this.handlePostCommented(event.data, io, redisClient);
        break;
      case 'user.followed':
        await this.handleUserFollowed(event.data, io, redisClient);
        break;
      case 'new.post':
        await this.handleNewPost(event.data, io, redisClient);
        break;
      default:
        console.log('Unknown event type:', event.event);
    }
  }

  async handleUserEvent(event, io, redisClient) {
    console.log('👤 Processing user event:', event.event);

    switch (event.event) {
      case 'user.login':
        await this.handleUserLogin(event.data, io, redisClient);
        break;
      case 'user.logout':
        await this.handleUserLogout(event.data, io, redisClient);
        break;
      default:
        console.log('Unknown user event:', event.event);
    }
  }

  // Handle post liked
  async handlePostLiked(data, io, redisClient) {
    const { postId, postOwnerId, likedByUserId, likedByUsername, timestamp } = data;

    // Check if user is online
    const isOnline = await redisClient.get(`online:${postOwnerId}`);

    // Create notification in database
    const notification = new Notification({
      userId: postOwnerId,
      type: 'like',
      actorId: likedByUserId,
      actorUsername: likedByUsername,
      targetId: postId,
      targetType: 'post',
      content: `${likedByUsername} liked your post`,
      createdAt: new Date(timestamp)
    });

    await notification.save();

    // Send real-time notification if user is online
    if (isOnline) {
      io.to(`user:${postOwnerId}`).emit('notification', {
        id: notification._id,
        type: 'like',
        actor: {
          id: likedByUserId,
          username: likedByUsername
        },
        targetId: postId,
        content: `${likedByUsername} liked your post`,
        timestamp: notification.createdAt
      });
    }
  }

  // Handle post commented
  async handlePostCommented(data, io, redisClient) {
    const { postId, postOwnerId, commentByUserId, commentByUsername, commentContent, timestamp } = data;

    const isOnline = await redisClient.get(`online:${postOwnerId}`);

    const notification = new Notification({
      userId: postOwnerId,
      type: 'comment',
      actorId: commentByUserId,
      actorUsername: commentByUsername,
      targetId: postId,
      targetType: 'post',
      content: `${commentByUsername} commented: "${commentContent}"`,
      createdAt: new Date(timestamp)
    });

    await notification.save();

    if (isOnline) {
      io.to(`user:${postOwnerId}`).emit('notification', {
        id: notification._id,
        type: 'comment',
        actor: {
          id: commentByUserId,
          username: commentByUsername
        },
        targetId: postId,
        content: `${commentByUsername} commented on your post`,
        comment: commentContent,
        timestamp: notification.createdAt
      });
    }
  }

  // Handle user followed
  async handleUserFollowed(data, io, redisClient) {
    const { followerId, followingId, timestamp } = data;

    const isOnline = await redisClient.get(`online:${followingId}`);

    const notification = new Notification({
      userId: followingId,
      type: 'follow',
      actorId: followerId,
      actorUsername: data.followerUsername,
      content: `${data.followerUsername} started following you`,
      createdAt: new Date(timestamp)
    });

    await notification.save();

    if (isOnline) {
      io.to(`user:${followingId}`).emit('notification', {
        id: notification._id,
        type: 'follow',
        actor: {
          id: followerId,
          username: data.followerUsername
        },
        content: `${data.followerUsername} started following you`,
        timestamp: notification.createdAt
      });
    }
  }

  // Handle new post from followed users
  async handleNewPost(data, io, redisClient) {
    const { postId, userId, username, timestamp } = data;

    // In production, you'd fetch followers from auth service
    // For now, we'll just broadcast to a room
    io.to(`user:${userId}`).emit('new-post', {
      postId,
      userId,
      username,
      timestamp
    });
  }

  // Handle user login
  async handleUserLogin(data, io, redisClient) {
    const { userId, timestamp } = data;
    
    // Notify followers that user is online
    io.emit('user:online', { userId, timestamp });
  }

  // Handle user logout
  async handleUserLogout(data, io, redisClient) {
    const { userId, timestamp } = data;
    
    // Notify followers that user is offline
    io.emit('user:offline', { userId, timestamp });
  }

  // Get user notifications
  async getUserNotifications(userId) {
    const notifications = await Notification.find({ userId })
      .sort({ createdAt: -1 })
      .limit(50);

    const unreadCount = await Notification.countDocuments({
      userId,
      read: false
    });

    return {
      notifications,
      unreadCount
    };
  }

  // Mark notification as read
  async markAsRead(userId, notificationIds) {
    await Notification.updateMany(
      {
        _id: { $in: notificationIds },
        userId
      },
      { read: true }
    );
  }

  // Mark all as read
  async markAllAsRead(userId) {
    await Notification.updateMany(
      { userId, read: false },
      { read: true }
    );
  }
}

module.exports = new NotificationHandler();