const Post = require('../models/Post');
const { uploadImage, deleteImage } = require('../utils/s3Upload');
const { validationResult } = require('express-validator');

// Create post
exports.createPost = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { content, image } = req.body;

    const post = new Post({
      content,
      image,
      user: req.user.userId,
      username: req.user.username,
      userAvatar: req.user.avatar
    });

    await post.save();

    // Cache the post
    await req.app.locals.redis.setex(
      `post:${post._id}`,
      3600, // 1 hour
      JSON.stringify(post)
    );

    // Publish post created event
    if (req.app.locals.channel) {
      req.app.locals.channel.publish(
        'post_events',
        '',
        Buffer.from(JSON.stringify({
          event: 'post.created',
          data: {
            postId: post._id,
            userId: req.user.userId,
            username: req.user.username,
            content: content.substring(0, 100),
            timestamp: new Date().toISOString()
          }
        }))
      );
    }

    res.status(201).json(post);

  } catch (error) {
    req.app.locals.logger.error('Create post error:', error);
    res.status(500).json({ error: 'Failed to create post' });
  }
};

// Get feed with pagination
exports.getFeed = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    // Try to get from cache first
    const cacheKey = `feed:${page}:${limit}`;
    const cachedFeed = await req.app.locals.redis.get(cacheKey);
    
    if (cachedFeed && !req.query.noCache) {
      return res.json(JSON.parse(cachedFeed));
    }

    // Build query based on following (if authenticated)
    let query = {};
    if (req.user) {
      // In production, you'd get following list from auth service
      // For now, we'll just show all posts
      query = {};
    }

    const posts = await Post.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('comments.user', 'username avatar')
      .lean();

    const total = await Post.countDocuments(query);

    const result = {
      posts,
      pagination: {
        currentPage: page,
        totalPages: Math.ceil(total / limit),
        totalPosts: total,
        hasMore: page < Math.ceil(total / limit)
      }
    };

    // Cache for 5 minutes
    await req.app.locals.redis.setex(cacheKey, 300, JSON.stringify(result));

    res.json(result);

  } catch (error) {
    req.app.locals.logger.error('Get feed error:', error);
    res.status(500).json({ error: 'Failed to get feed' });
  }
};

// Get single post
exports.getPost = async (req, res) => {
  try {
    const { postId } = req.params;

    // Try cache first
    const cachedPost = await req.app.locals.redis.get(`post:${postId}`);
    if (cachedPost) {
      return res.json(JSON.parse(cachedPost));
    }

    const post = await Post.findById(postId)
      .populate('comments.user', 'username avatar')
      .lean();

    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    // Cache for 1 hour
    await req.app.locals.redis.setex(`post:${postId}`, 3600, JSON.stringify(post));

    res.json(post);

  } catch (error) {
    req.app.locals.logger.error('Get post error:', error);
    res.status(500).json({ error: 'Failed to get post' });
  }
};

// Update post
exports.updatePost = async (req, res) => {
  try {
    const { postId } = req.params;
    const { content, image } = req.body;

    const post = await Post.findById(postId);
    
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    // Check ownership
    if (post.user.toString() !== req.user.userId) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    // Save edit history
    post.editHistory.push({
      content: post.content,
      editedAt: new Date()
    });

    post.content = content || post.content;
    post.image = image || post.image;
    post.isEdited = true;
    await post.save();

    // Invalidate cache
    await req.app.locals.redis.del(`post:${postId}`);
    await req.app.locals.redis.del('feed:*');

    res.json(post);

  } catch (error) {
    req.app.locals.logger.error('Update post error:', error);
    res.status(500).json({ error: 'Failed to update post' });
  }
};

// Delete post
exports.deletePost = async (req, res) => {
  try {
    const { postId } = req.params;

    const post = await Post.findById(postId);
    
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    // Check ownership
    if (post.user.toString() !== req.user.userId) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    // Delete image from S3 if exists
    if (post.image && post.image.includes('amazonaws.com')) {
      await deleteImage(post.image);
    }

    await post.deleteOne();

    // Invalidate cache
    await req.app.locals.redis.del(`post:${postId}`);
    await req.app.locals.redis.del('feed:*');

    // Publish delete event
    if (req.app.locals.channel) {
      req.app.locals.channel.publish(
        'post_events',
        '',
        Buffer.from(JSON.stringify({
          event: 'post.deleted',
          data: {
            postId,
            userId: req.user.userId,
            timestamp: new Date().toISOString()
          }
        }))
      );
    }

    res.json({ message: 'Post deleted successfully' });

  } catch (error) {
    req.app.locals.logger.error('Delete post error:', error);
    res.status(500).json({ error: 'Failed to delete post' });
  }
};

// Like post
exports.likePost = async (req, res) => {
  try {
    const { postId } = req.params;

    const post = await Post.findById(postId);
    
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    if (post.likes.includes(req.user.userId)) {
      return res.status(400).json({ error: 'Post already liked' });
    }

    post.likes.push(req.user.userId);
    await post.save();

    // Invalidate cache
    await req.app.locals.redis.del(`post:${postId}`);

    // Publish like event for notifications
    if (req.app.locals.channel && post.user.toString() !== req.user.userId) {
      req.app.locals.channel.publish(
        'notification_events',
        '',
        Buffer.from(JSON.stringify({
          event: 'post.liked',
          data: {
            postId: post._id,
            postOwnerId: post.user,
            likedByUserId: req.user.userId,
            likedByUsername: req.user.username,
            timestamp: new Date().toISOString()
          }
        }))
      );
    }

    res.json({
      liked: true,
      likesCount: post.likes.length
    });

  } catch (error) {
    req.app.locals.logger.error('Like post error:', error);
    res.status(500).json({ error: 'Failed to like post' });
  }
};

// Unlike post
exports.unlikePost = async (req, res) => {
  try {
    const { postId } = req.params;

    const post = await Post.findById(postId);
    
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    if (!post.likes.includes(req.user.userId)) {
      return res.status(400).json({ error: 'Post not liked' });
    }

    post.likes = post.likes.filter(id => id.toString() !== req.user.userId);
    await post.save();

    // Invalidate cache
    await req.app.locals.redis.del(`post:${postId}`);

    res.json({
      liked: false,
      likesCount: post.likes.length
    });

  } catch (error) {
    req.app.locals.logger.error('Unlike post error:', error);
    res.status(500).json({ error: 'Failed to unlike post' });
  }
};

// Add comment
exports.addComment = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { postId } = req.params;
    const { content } = req.body;

    const post = await Post.findById(postId);
    
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    const comment = {
      user: req.user.userId,
      username: req.user.username,
      userAvatar: req.user.avatar,
      content
    };

    post.comments.push(comment);
    await post.save();

    // Invalidate cache
    await req.app.locals.redis.del(`post:${postId}`);

    // Publish comment event for notifications
    if (req.app.locals.channel && post.user.toString() !== req.user.userId) {
      req.app.locals.channel.publish(
        'notification_events',
        '',
        Buffer.from(JSON.stringify({
          event: 'post.commented',
          data: {
            postId: post._id,
            postOwnerId: post.user,
            commentByUserId: req.user.userId,
            commentByUsername: req.user.username,
            commentContent: content.substring(0, 50),
            timestamp: new Date().toISOString()
          }
        }))
      );
    }

    res.status(201).json(post.comments[post.comments.length - 1]);

  } catch (error) {
    req.app.locals.logger.error('Add comment error:', error);
    res.status(500).json({ error: 'Failed to add comment' });
  }
};

// Delete comment
exports.deleteComment = async (req, res) => {
  try {
    const { postId, commentId } = req.params;

    const post = await Post.findById(postId);
    
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    const comment = post.comments.id(commentId);
    
    if (!comment) {
      return res.status(404).json({ error: 'Comment not found' });
    }

    // Check ownership (comment owner or post owner)
    if (comment.user.toString() !== req.user.userId && 
        post.user.toString() !== req.user.userId) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    comment.remove();
    await post.save();

    // Invalidate cache
    await req.app.locals.redis.del(`post:${postId}`);

    res.json({ message: 'Comment deleted successfully' });

  } catch (error) {
    req.app.locals.logger.error('Delete comment error:', error);
    res.status(500).json({ error: 'Failed to delete comment' });
  }
};

// Save post
exports.savePost = async (req, res) => {
  try {
    const { postId } = req.params;

    const post = await Post.findById(postId);
    
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    if (post.savedBy.includes(req.user.userId)) {
      return res.status(400).json({ error: 'Post already saved' });
    }

    post.savedBy.push(req.user.userId);
    await post.save();

    res.json({ saved: true });

  } catch (error) {
    req.app.locals.logger.error('Save post error:', error);
    res.status(500).json({ error: 'Failed to save post' });
  }
};

// Unsave post
exports.unsavePost = async (req, res) => {
  try {
    const { postId } = req.params;

    const post = await Post.findById(postId);
    
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    if (!post.savedBy.includes(req.user.userId)) {
      return res.status(400).json({ error: 'Post not saved' });
    }

    post.savedBy = post.savedBy.filter(id => id.toString() !== req.user.userId);
    await post.save();

    res.json({ saved: false });

  } catch (error) {
    req.app.locals.logger.error('Unsave post error:', error);
    res.status(500).json({ error: 'Failed to unsave post' });
  }
};

// Get user posts
exports.getUserPosts = async (req, res) => {
  try {
    const { userId } = req.params;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const posts = await Post.find({ user: userId })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    const total = await Post.countDocuments({ user: userId });

    res.json({
      posts,
      pagination: {
        currentPage: page,
        totalPages: Math.ceil(total / limit),
        totalPosts: total,
        hasMore: page < Math.ceil(total / limit)
      }
    });

  } catch (error) {
    req.app.locals.logger.error('Get user posts error:', error);
    res.status(500).json({ error: 'Failed to get user posts' });
  }
};

// Search posts
exports.searchPosts = async (req, res) => {
  try {
    const { q } = req.query;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    if (!q || q.length < 2) {
      return res.json({ posts: [], pagination: { total: 0 } });
    }

    const posts = await Post.find({
      $text: { $search: q }
    })
    .sort({ score: { $meta: 'textScore' } })
    .skip(skip)
    .limit(limit)
    .lean();

    const total = await Post.countDocuments({
      $text: { $search: q }
    });

    res.json({
      posts,
      pagination: {
        currentPage: page,
        totalPages: Math.ceil(total / limit),
        totalPosts: total,
        hasMore: page < Math.ceil(total / limit)
      }
    });

  } catch (error) {
    req.app.locals.logger.error('Search posts error:', error);
    res.status(500).json({ error: 'Failed to search posts' });
  }
};

// Get trending posts
exports.getTrending = async (req, res) => {
  try {
    const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const posts = await Post.aggregate([
      {
        $match: {
          createdAt: { $gte: oneWeekAgo }
        }
      },
      {
        $addFields: {
          engagement: {
            $add: [
              { $size: '$likes' },
              { $multiply: [{ $size: '$comments' }, 2] },
              { $multiply: ['$shares', 3] }
            ]
          }
        }
      },
      {
        $sort: { engagement: -1 }
      },
      {
        $limit: 20
      }
    ]);

    res.json(posts);

  } catch (error) {
    req.app.locals.logger.error('Get trending error:', error);
    res.status(500).json({ error: 'Failed to get trending posts' });
  }
};

// Report post
exports.reportPost = async (req, res) => {
  try {
    const { postId } = req.params;
    const { reason } = req.body;

    // In production, you'd save this to a reports collection
    // For now, just log it
    req.app.locals.logger.info(`Post ${postId} reported by user ${req.user.userId}: ${reason}`);

    res.json({ message: 'Post reported successfully' });

  } catch (error) {
    req.app.locals.logger.error('Report post error:', error);
    res.status(500).json({ error: 'Failed to report post' });
  }
};

// Upload image
exports.uploadImage = async (req, res) => {
  try {
    const upload = uploadImage.single('image');

    upload(req, res, async (err) => {
      if (err) {
        return res.status(400).json({ error: err.message });
      }

      if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
      }

      res.json({
        imageUrl: req.file.location,
        message: 'Upload successful'
      });
    });

  } catch (error) {
    req.app.locals.logger.error('Upload image error:', error);
    res.status(500).json({ error: 'Failed to upload image' });
  }
};