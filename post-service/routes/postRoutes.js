const express = require('express');
const router = express.Router();
const postController = require('../controllers/postController');
const { authenticate } = require('../middleware/auth');
const { validatePost, validateComment } = require('../middleware/validation');
const rateLimit = require('express-rate-limit');

// Rate limiting for post creation
const createPostLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10, // limit each IP to 10 posts per hour
  skipSuccessfulRequests: true
});

// Public routes
router.get('/feed', postController.getFeed);
router.get('/trending', postController.getTrending);
router.get('/search', postController.searchPosts);
router.get('/:postId', postController.getPost);
router.get('/user/:userId', postController.getUserPosts);

// Protected routes
router.use(authenticate);

router.post('/', createPostLimiter, validatePost, postController.createPost);
router.put('/:postId', validatePost, postController.updatePost);
router.delete('/:postId', postController.deletePost);
router.post('/:postId/like', postController.likePost);
router.delete('/:postId/like', postController.unlikePost);
router.post('/:postId/comment', validateComment, postController.addComment);
router.delete('/:postId/comment/:commentId', postController.deleteComment);
router.post('/:postId/save', postController.savePost);
router.delete('/:postId/save', postController.unsavePost);
router.post('/:postId/report', postController.reportPost);
router.post('/upload', postController.uploadImage);

module.exports = router;