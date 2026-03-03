const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const authController = require('../controllers/authController');

// Public routes
router.get('/search', userController.searchUsers);
router.get('/:userId', userController.getUser);

// Protected routes
router.use(authController.authenticate);

router.post('/:userId/follow', userController.followUser);
router.delete('/:userId/follow', userController.unfollowUser);
router.get('/:userId/followers', userController.getFollowers);
router.get('/:userId/following', userController.getFollowing);
router.get('/:userId/suggestions', userController.getSuggestions);

module.exports = router;