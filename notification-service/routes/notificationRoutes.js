const express = require('express');
const router = express.Router();
const Notification = require('../models/Notification');
const { authenticate } = require('../middleware/auth');

// Get user notifications
router.get('/', authenticate, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;

    const notifications = await Notification.getUserNotifications(
      req.user.userId,
      page,
      limit
    );

    const unreadCount = await Notification.getUnreadCount(req.user.userId);

    res.json({
      notifications,
      unreadCount,
      pagination: {
        currentPage: page,
        limit,
        hasMore: notifications.length === limit
      }
    });

  } catch (error) {
    req.app.locals.logger.error('Get notifications error:', error);
    res.status(500).json({ error: 'Failed to get notifications' });
  }
});

// Get unread count
router.get('/unread-count', authenticate, async (req, res) => {
  try {
    const count = await Notification.getUnreadCount(req.user.userId);
    res.json({ count });

  } catch (error) {
    req.app.locals.logger.error('Get unread count error:', error);
    res.status(500).json({ error: 'Failed to get unread count' });
  }
});

// Mark notification as read
router.post('/:notificationId/read', authenticate, async (req, res) => {
  try {
    const notification = await Notification.findById(req.params.notificationId);
    
    if (!notification) {
      return res.status(404).json({ error: 'Notification not found' });
    }

    if (notification.userId.toString() !== req.user.userId) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    await notification.markAsRead();

    // Emit socket event
    req.app.locals.io.to(`user:${req.user.userId}`).emit('notification:read', {
      notificationId: notification._id
    });

    res.json({ message: 'Notification marked as read' });

  } catch (error) {
    req.app.locals.logger.error('Mark read error:', error);
    res.status(500).json({ error: 'Failed to mark notification as read' });
  }
});

// Mark multiple notifications as read
router.post('/read-multiple', authenticate, async (req, res) => {
  try {
    const { notificationIds } = req.body;

    await Notification.markMultipleAsRead(req.user.userId, notificationIds);

    // Emit socket event for each notification
    notificationIds.forEach(id => {
      req.app.locals.io.to(`user:${req.user.userId}`).emit('notification:read', {
        notificationId: id
      });
    });

    res.json({ message: 'Notifications marked as read' });

  } catch (error) {
    req.app.locals.logger.error('Mark multiple read error:', error);
    res.status(500).json({ error: 'Failed to mark notifications as read' });
  }
});

// Mark all as read
router.post('/read-all', authenticate, async (req, res) => {
  try {
    await Notification.markAllAsRead(req.user.userId);

    // Emit socket event
    req.app.locals.io.to(`user:${req.user.userId}`).emit('notifications:allRead');

    res.json({ message: 'All notifications marked as read' });

  } catch (error) {
    req.app.locals.logger.error('Mark all read error:', error);
    res.status(500).json({ error: 'Failed to mark all as read' });
  }
});

// Delete notification
router.delete('/:notificationId', authenticate, async (req, res) => {
  try {
    const notification = await Notification.findById(req.params.notificationId);
    
    if (!notification) {
      return res.status(404).json({ error: 'Notification not found' });
    }

    if (notification.userId.toString() !== req.user.userId) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    await notification.deleteOne();

    res.json({ message: 'Notification deleted' });

  } catch (error) {
    req.app.locals.logger.error('Delete notification error:', error);
    res.status(500).json({ error: 'Failed to delete notification' });
  }
});

// Clear all notifications
router.delete('/', authenticate, async (req, res) => {
  try {
    await Notification.deleteMany({ userId: req.user.userId });

    res.json({ message: 'All notifications cleared' });

  } catch (error) {
    req.app.locals.logger.error('Clear notifications error:', error);
    res.status(500).json({ error: 'Failed to clear notifications' });
  }
});

module.exports = router;