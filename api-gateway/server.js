const express = require('express');
const proxy = require('express-http-proxy');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const morgan = require('morgan');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 8080;

// Service URLs
const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL || 'http://localhost:5001';
const POST_SERVICE_URL = process.env.POST_SERVICE_URL || 'http://localhost:5002';
const NOTIFICATION_SERVICE_URL = process.env.NOTIFICATION_SERVICE_URL || 'http://localhost:5003';

// Middleware
app.use(helmet());
app.use(compression());
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3001',
  credentials: true
}));
app.use(express.json());
app.use(morgan('combined'));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP, please try again later.'
});
app.use('/api/', limiter);

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'OK',
    service: 'api-gateway',
    timestamp: new Date().toISOString(),
    services: {
      auth: AUTH_SERVICE_URL,
      post: POST_SERVICE_URL,
      notification: NOTIFICATION_SERVICE_URL
    }
  });
});

// JWT validation middleware
const validateToken = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  
  if (!token) {
    // For routes that don't require authentication, continue
    if (req.path.includes('/public') || req.method === 'GET') {
      return next();
    }
    return res.status(401).json({ error: 'Authentication required' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired' });
    }
    return res.status(401).json({ error: 'Invalid token' });
  }
};

// Apply token validation to all /api routes
app.use('/api', validateToken);

// Proxy routes to microservices
app.use('/api/auth', proxy(AUTH_SERVICE_URL, {
  proxyReqPathResolver: (req) => {
    return `/api/auth${req.url}`;
  },
  proxyErrorHandler: (err, res, next) => {
    console.error('Auth service proxy error:', err);
    res.status(503).json({ error: 'Auth service unavailable' });
  }
}));

app.use('/api/posts', proxy(POST_SERVICE_URL, {
  proxyReqPathResolver: (req) => {
    return `/api/posts${req.url}`;
  },
  proxyReqOptDecorator: (proxyReqOpts, srcReq) => {
    if (srcReq.user) {
      proxyReqOpts.headers['X-User-Id'] = srcReq.user.userId;
      proxyReqOpts.headers['X-User-Username'] = srcReq.user.username;
    }
    return proxyReqOpts;
  },
  proxyErrorHandler: (err, res, next) => {
    console.error('Post service proxy error:', err);
    res.status(503).json({ error: 'Post service unavailable' });
  }
}));

app.use('/api/notifications', proxy(NOTIFICATION_SERVICE_URL, {
  proxyReqPathResolver: (req) => {
    return `/api/notifications${req.url}`;
  },
  proxyReqOptDecorator: (proxyReqOpts, srcReq) => {
    if (srcReq.user) {
      proxyReqOpts.headers['X-User-Id'] = srcReq.user.userId;
    }
    return proxyReqOpts;
  },
  proxyErrorHandler: (err, res, next) => {
    console.error('Notification service proxy error:', err);
    res.status(503).json({ error: 'Notification service unavailable' });
  }
}));

// WebSocket proxy for notification service
app.use('/socket.io', proxy(NOTIFICATION_SERVICE_URL, {
  proxyReqPathResolver: (req) => {
    return `/socket.io${req.url}`;
  }
}));

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Gateway error:', err.stack);
  res.status(500).json({ error: 'Internal gateway error' });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 API Gateway running on port ${PORT}`);
  console.log(`🔗 Auth Service: ${AUTH_SERVICE_URL}`);
  console.log(`🔗 Post Service: ${POST_SERVICE_URL}`);
  console.log(`🔗 Notification Service: ${NOTIFICATION_SERVICE_URL}`);
});

module.exports = app;