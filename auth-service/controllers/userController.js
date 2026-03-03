const User = require('../models/User');

// Get user by ID
exports.getUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.userId)
      .select('-password -verificationToken -resetPasswordToken -resetPasswordExpires')
      .populate('followers', 'username avatar bio')
      .populate('following', 'username avatar bio');
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Get post count (would come from post service in production)
    const postCount = 0; // This would be fetched from post service

    res.json({
      user,
      stats: {
        followers: user.followers.length,
        following: user.following.length,
        posts: postCount
      }
    });

  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ error: 'Failed to get user' });
  }
};

// Follow user
exports.followUser = async (req, res) => {
  try {
    const targetUserId = req.params.userId;
    const currentUserId = req.user.userId;

    if (targetUserId === currentUserId) {
      return res.status(400).json({ error: 'Cannot follow yourself' });
    }

    const targetUser = await User.findById(targetUserId);
    const currentUser = await User.findById(currentUserId);

    if (!targetUser || !currentUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Check if already following
    if (currentUser.following.includes(targetUserId)) {
      return res.status(400).json({ error: 'Already following this user' });
    }

    // Add to following/followers
    currentUser.following.push(targetUserId);
    targetUser.followers.push(currentUserId);

    await currentUser.save();
    await targetUser.save();

    // Publish follow event for notifications
    if (req.app.locals.channel) {
      req.app.locals.channel.publish(
        'notification_events',
        '',
        Buffer.from(JSON.stringify({
          event: 'user.followed',
          data: {
            followerId: currentUserId,
            followerUsername: currentUser.username,
            followingId: targetUserId,
            timestamp: new Date().toISOString()
          }
        }))
      );
    }

    res.json({
      message: 'User followed successfully',
      following: true
    });

  } catch (error) {
    console.error('Follow user error:', error);
    res.status(500).json({ error: 'Failed to follow user' });
  }
};

// Unfollow user
exports.unfollowUser = async (req, res) => {
  try {
    const targetUserId = req.params.userId;
    const currentUserId = req.user.userId;

    if (targetUserId === currentUserId) {
      return res.status(400).json({ error: 'Cannot unfollow yourself' });
    }

    const targetUser = await User.findById(targetUserId);
    const currentUser = await User.findById(currentUserId);

    if (!targetUser || !currentUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Remove from following/followers
    currentUser.following = currentUser.following.filter(
      id => id.toString() !== targetUserId
    );
    targetUser.followers = targetUser.followers.filter(
      id => id.toString() !== currentUserId
    );

    await currentUser.save();
    await targetUser.save();

    res.json({
      message: 'User unfollowed successfully',
      following: false
    });

  } catch (error) {
    console.error('Unfollow user error:', error);
    res.status(500).json({ error: 'Failed to unfollow user' });
  }
};

// Get followers
exports.getFollowers = async (req, res) => {
  try {
    const user = await User.findById(req.params.userId)
      .populate('followers', 'username avatar bio');
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ followers: user.followers });

  } catch (error) {
    console.error('Get followers error:', error);
    res.status(500).json({ error: 'Failed to get followers' });
  }
};

// Get following
exports.getFollowing = async (req, res) => {
  try {
    const user = await User.findById(req.params.userId)
      .populate('following', 'username avatar bio');
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ following: user.following });

  } catch (error) {
    console.error('Get following error:', error);
    res.status(500).json({ error: 'Failed to get following' });
  }
};

// Search users
exports.searchUsers = async (req, res) => {
  try {
    const { q } = req.query;
    
    if (!q || q.length < 2) {
      return res.json([]);
    }

    const users = await User.find({
      $or: [
        { username: { $regex: q, $options: 'i' } },
        { email: { $regex: q, $options: 'i' } },
        { bio: { $regex: q, $options: 'i' } }
      ]
    })
    .select('username avatar bio followers following')
    .limit(20);

    // Add follower counts
    const usersWithStats = users.map(user => ({
      ...user.toObject(),
      followerCount: user.followers.length,
      followingCount: user.following.length
    }));

    res.json(usersWithStats);

  } catch (error) {
    console.error('Search users error:', error);
    res.status(500).json({ error: 'Failed to search users' });
  }
};

// Get user suggestions
exports.getSuggestions = async (req, res) => {
  try {
    const currentUserId = req.user.userId;

    // Get users not followed by current user
    const currentUser = await User.findById(currentUserId);
    
    const suggestions = await User.aggregate([
      {
        $match: {
          _id: { $ne: currentUser._id, $nin: currentUser.following }
        }
      },
      {
        $lookup: {
          from: 'users',
          localField: 'followers',
          foreignField: '_id',
          as: 'followerDetails'
        }
      },
      {
        $addFields: {
          followerCount: { $size: '$followers' },
          isFollowedByCurrentUser: {
            $in: [currentUser._id, '$followers']
          }
        }
      },
      {
        $sort: { followerCount: -1, createdAt: -1 }
      },
      {
        $limit: 10
      },
      {
        $project: {
          password: 0,
          email: 0,
          verificationToken: 0,
          resetPasswordToken: 0,
          resetPasswordExpires: 0
        }
      }
    ]);

    res.json(suggestions);

  } catch (error) {
    console.error('Get suggestions error:', error);
    res.status(500).json({ error: 'Failed to get suggestions' });
  }
};