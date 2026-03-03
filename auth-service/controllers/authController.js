const User = require('../models/User');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { validationResult } = require('express-validator');

// Generate tokens
const generateTokens = (user) => {
  const accessToken = jwt.sign(
    { 
      userId: user._id, 
      username: user.username,
      email: user.email,
      role: user.role 
    },
    process.env.JWT_SECRET,
    { expiresIn: '15m' }
  );

  const refreshToken = jwt.sign(
    { userId: user._id },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: '7d' }
  );

  return { accessToken, refreshToken };
};

// Register new user
exports.register = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { username, email, password } = req.body;

    // Check if user exists
    const existingUser = await User.findOne({ 
      $or: [{ email }, { username }] 
    });
    
    if (existingUser) {
      if (existingUser.email === email) {
        return res.status(400).json({ error: 'Email already registered' });
      }
      if (existingUser.username === username) {
        return res.status(400).json({ error: 'Username already taken' });
      }
    }

    // Create verification token
    const verificationToken = crypto.randomBytes(32).toString('hex');

    // Create user
    const user = new User({
      username,
      email,
      password,
      verificationToken
    });

    await user.save();

    // Generate tokens
    const { accessToken, refreshToken } = generateTokens(user);

    // Store refresh token in Redis
    await req.app.locals.redis.setex(
      `refresh:${user._id}`,
      7 * 24 * 60 * 60, // 7 days in seconds
      refreshToken
    );

    // Publish user created event
    if (req.app.locals.channel) {
      req.app.locals.channel.publish(
        'user_events',
        '',
        Buffer.from(JSON.stringify({
          event: 'user.created',
          data: {
            userId: user._id,
            username: user.username,
            email: user.email,
            timestamp: new Date().toISOString()
          }
        }))
      );
    }

    // TODO: Send verification email
    // sendVerificationEmail(user.email, verificationToken);

    res.status(201).json({
      message: 'Registration successful. Please verify your email.',
      accessToken,
      refreshToken,
      user: user.getPublicProfile()
    });

  } catch (error) {
    req.app.locals.logger.error('Register error:', error);
    res.status(500).json({ error: 'Registration failed' });
  }
};

// Login user
exports.login = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { email, password } = req.body;

    // Find user with password field
    const user = await User.findOne({ email }).select('+password');
    
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Check password
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Check if email is verified
    if (!user.isVerified) {
      return res.status(401).json({ error: 'Please verify your email first' });
    }

    // Update online status
    user.isOnline = true;
    user.lastSeen = new Date();
    await user.save();

    // Generate tokens
    const { accessToken, refreshToken } = generateTokens(user);

    // Store refresh token
    await req.app.locals.redis.setex(
      `refresh:${user._id}`,
      7 * 24 * 60 * 60,
      refreshToken
    );

    // Publish login event
    if (req.app.locals.channel) {
      req.app.locals.channel.publish(
        'user_events',
        '',
        Buffer.from(JSON.stringify({
          event: 'user.login',
          data: {
            userId: user._id,
            timestamp: new Date().toISOString()
          }
        }))
      );
    }

    res.json({
      accessToken,
      refreshToken,
      user: user.getPublicProfile()
    });

  } catch (error) {
    req.app.locals.logger.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
};

// Logout
exports.logout = async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) {
      return res.status(200).json({ message: 'Already logged out' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Remove refresh token
    await req.app.locals.redis.del(`refresh:${decoded.userId}`);

    // Add token to blacklist
    await req.app.locals.redis.setex(
      `blacklist:${token}`,
      15 * 60, // 15 minutes
      'true'
    );

    // Update user status
    await User.findByIdAndUpdate(decoded.userId, {
      isOnline: false,
      lastSeen: new Date()
    });

    // Publish logout event
    if (req.app.locals.channel) {
      req.app.locals.channel.publish(
        'user_events',
        '',
        Buffer.from(JSON.stringify({
          event: 'user.logout',
          data: {
            userId: decoded.userId,
            timestamp: new Date().toISOString()
          }
        }))
      );
    }

    res.json({ message: 'Logged out successfully' });

  } catch (error) {
    req.app.locals.logger.error('Logout error:', error);
    res.status(500).json({ error: 'Logout failed' });
  }
};

// Refresh token
exports.refreshToken = async (req, res) => {
  try {
    const { refreshToken } = req.body;
    
    if (!refreshToken) {
      return res.status(401).json({ error: 'Refresh token required' });
    }

    // Verify refresh token
    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);

    // Check if token exists in Redis
    const storedToken = await req.app.locals.redis.get(`refresh:${decoded.userId}`);
    
    if (storedToken !== refreshToken) {
      return res.status(401).json({ error: 'Invalid refresh token' });
    }

    // Get user
    const user = await User.findById(decoded.userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Generate new tokens
    const { accessToken, refreshToken: newRefreshToken } = generateTokens(user);

    // Update refresh token in Redis
    await req.app.locals.redis.setex(
      `refresh:${user._id}`,
      7 * 24 * 60 * 60,
      newRefreshToken
    );

    res.json({
      accessToken,
      refreshToken: newRefreshToken
    });

  } catch (error) {
    req.app.locals.logger.error('Refresh token error:', error);
    
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Refresh token expired' });
    }
    
    res.status(401).json({ error: 'Invalid refresh token' });
  }
};

// Verify token
exports.verifyToken = async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    
    if (!token) {
      return res.status(401).json({ error: 'No token provided' });
    }

    // Check blacklist
    const isBlacklisted = await req.app.locals.redis.get(`blacklist:${token}`);
    if (isBlacklisted) {
      return res.status(401).json({ error: 'Token has been revoked' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    const user = await User.findById(decoded.userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ 
      valid: true,
      user: user.getPublicProfile() 
    });

  } catch (error) {
    req.app.locals.logger.error('Token verification error:', error);
    
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired' });
    }
    
    res.status(401).json({ error: 'Invalid token' });
  }
};

// Verify email
exports.verifyEmail = async (req, res) => {
  try {
    const { token } = req.params;

    const user = await User.findOne({ verificationToken: token });
    
    if (!user) {
      return res.status(400).json({ error: 'Invalid or expired verification token' });
    }

    user.isVerified = true;
    user.verificationToken = undefined;
    await user.save();

    res.json({ message: 'Email verified successfully' });

  } catch (error) {
    req.app.locals.logger.error('Email verification error:', error);
    res.status(500).json({ error: 'Email verification failed' });
  }
};

// Forgot password
exports.forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    const user = await User.findOne({ email });
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Generate reset token
    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetTokenHash = crypto
      .createHash('sha256')
      .update(resetToken)
      .digest('hex');

    // Save hashed token
    user.resetPasswordToken = resetTokenHash;
    user.resetPasswordExpires = Date.now() + 3600000; // 1 hour
    await user.save();

    // TODO: Send reset email
    // sendResetPasswordEmail(user.email, resetToken);

    res.json({ message: 'Password reset email sent' });

  } catch (error) {
    req.app.locals.logger.error('Forgot password error:', error);
    res.status(500).json({ error: 'Failed to process request' });
  }
};

// Reset password
exports.resetPassword = async (req, res) => {
  try {
    const { token } = req.params;
    const { password } = req.body;

    // Hash token
    const resetTokenHash = crypto
      .createHash('sha256')
      .update(token)
      .digest('hex');

    const user = await User.findOne({
      resetPasswordToken: resetTokenHash,
      resetPasswordExpires: { $gt: Date.now() }
    });

    if (!user) {
      return res.status(400).json({ error: 'Invalid or expired reset token' });
    }

    // Update password
    user.password = password;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();

    res.json({ message: 'Password reset successful' });

  } catch (error) {
    req.app.locals.logger.error('Reset password error:', error);
    res.status(500).json({ error: 'Failed to reset password' });
  }
};

// Get current user profile
exports.getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user.userId)
      .populate('followers', 'username avatar')
      .populate('following', 'username avatar');
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ user: user.getPublicProfile() });

  } catch (error) {
    req.app.locals.logger.error('Get profile error:', error);
    res.status(500).json({ error: 'Failed to get profile' });
  }
};

// Update profile
exports.updateProfile = async (req, res) => {
  try {
    const { bio, avatar } = req.body;

    const user = await User.findByIdAndUpdate(
      req.user.userId,
      { 
        bio: bio || '',
        avatar: avatar || user.avatar,
        updatedAt: new Date()
      },
      { new: true, runValidators: true }
    );

    res.json({ user: user.getPublicProfile() });

  } catch (error) {
    req.app.locals.logger.error('Update profile error:', error);
    res.status(500).json({ error: 'Failed to update profile' });
  }
};

// Change password
exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    const user = await User.findById(req.user.userId).select('+password');
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Verify current password
    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    // Update password
    user.password = newPassword;
    await user.save();

    // Revoke all refresh tokens
    await req.app.locals.redis.del(`refresh:${user._id}`);

    res.json({ message: 'Password changed successfully' });

  } catch (error) {
    req.app.locals.logger.error('Change password error:', error);
    res.status(500).json({ error: 'Failed to change password' });
  }
};

// Authentication middleware
exports.authenticate = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    
    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    // Check blacklist
    const isBlacklisted = await req.app.locals.redis.get(`blacklist:${token}`);
    if (isBlacklisted) {
      return res.status(401).json({ error: 'Token has been revoked' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Check if user exists
    const user = await User.findById(decoded.userId);
    if (!user) {
      return res.status(401).json({ error: 'User no longer exists' });
    }

    req.user = decoded;
    next();

  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired' });
    }
    res.status(401).json({ error: 'Invalid token' });
  }
};