const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../../post-service/server');
const Post = require('../../post-service/models/Post');

describe('Post Service Unit Tests', () => {
  let authToken;
  const testUserId = '507f1f77bcf86cd799439011';
  const testUsername = 'testuser';

  beforeAll(() => {
    // Create test token
    authToken = jwt.sign(
      { userId: testUserId, username: testUsername },
      process.env.JWT_SECRET
    );
  });

  beforeEach(async () => {
    // Clear posts collection
    await Post.deleteMany({});
  });

  describe('POST /api/posts', () => {
    it('should create a new post', async () => {
      const postData = {
        content: 'Test post content',
        image: 'https://test.com/image.jpg'
      };

      const response = await request(app)
        .post('/api/posts')
        .set('Authorization', `Bearer ${authToken}`)
        .send(postData)
        .expect(201);

      expect(response.body).toHaveProperty('_id');
      expect(response.body.content).toBe(postData.content);
      expect(response.body.user).toBe(testUserId);
      expect(response.body.username).toBe(testUsername);
    });

    it('should validate post content length', async () => {
      const postData = {
        content: 'a'.repeat(501) // Too long
      };

      const response = await request(app)
        .post('/api/posts')
        .set('Authorization', `Bearer ${authToken}`)
        .send(postData)
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should require authentication', async () => {
      const response = await request(app)
        .post('/api/posts')
        .send({ content: 'Test' })
        .expect(401);

      expect(response.body).toHaveProperty('error');
    });
  });

  describe('GET /api/posts/feed', () => {
    beforeEach(async () => {
      // Create test posts
      const posts = [];
      for (let i = 0; i < 15; i++) {
        posts.push({
          content: `Test post ${i}`,
          user: testUserId,
          username: testUsername,
          createdAt: new Date(Date.now() - i * 3600000)
        });
      }
      await Post.insertMany(posts);
    });

    it('should get paginated feed', async () => {
      const response = await request(app)
        .get('/api/posts/feed?page=1&limit=10')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.posts).toHaveLength(10);
      expect(response.body.pagination.currentPage).toBe(1);
      expect(response.body.pagination.totalPages).toBe(2);
      expect(response.body.pagination.hasMore).toBe(true);
    });

    it('should return second page', async () => {
      const response = await request(app)
        .get('/api/posts/feed?page=2&limit=10')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.posts).toHaveLength(5);
      expect(response.body.pagination.currentPage).toBe(2);
      expect(response.body.pagination.hasMore).toBe(false);
    });

    it('should return posts in correct order', async () => {
      const response = await request(app)
        .get('/api/posts/feed')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      const posts = response.body.posts;
      for (let i = 0; i < posts.length - 1; i++) {
        expect(new Date(posts[i].createdAt) >= new Date(posts[i + 1].createdAt)).toBe(true);
      }
    });
  });

  describe('POST /api/posts/:postId/like', () => {
    let postId;

    beforeEach(async () => {
      const post = await Post.create({
        content: 'Test post',
        user: testUserId,
        username: testUsername,
        likes: []
      });
      postId = post._id;
    });

    it('should like a post', async () => {
      const response = await request(app)
        .post(`/api/posts/${postId}/like`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.liked).toBe(true);
      expect(response.body.likesCount).toBe(1);

      // Verify in database
      const post = await Post.findById(postId);
      expect(post.likes).toContainEqual(testUserId);
    });

    it('should unlike a post', async () => {
      // First like
      await Post.findByIdAndUpdate(postId, {
        $push: { likes: testUserId }
      });

      // Then unlike
      const response = await request(app)
        .post(`/api/posts/${postId}/like`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.liked).toBe(false);
      expect(response.body.likesCount).toBe(0);

      // Verify in database
      const post = await Post.findById(postId);
      expect(post.likes).not.toContainEqual(testUserId);
    });

    it('should return 404 for non-existent post', async () => {
      const fakeId = '507f1f77bcf86cd799439099';
      const response = await request(app)
        .post(`/api/posts/${fakeId}/like`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(404);

      expect(response.body).toHaveProperty('error');
    });
  });

  describe('POST /api/posts/:postId/comment', () => {
    let postId;

    beforeEach(async () => {
      const post = await Post.create({
        content: 'Test post',
        user: testUserId,
        username: testUsername,
        comments: []
      });
      postId = post._id;
    });

    it('should add a comment', async () => {
      const commentData = {
        content: 'Test comment'
      };

      const response = await request(app)
        .post(`/api/posts/${postId}/comment`)
        .set('Authorization', `Bearer ${authToken}`)
        .send(commentData)
        .expect(201);

      expect(response.body).toHaveProperty('_id');
      expect(response.body.content).toBe(commentData.content);
      expect(response.body.user).toBe(testUserId);
      expect(response.body.username).toBe(testUsername);

      // Verify in database
      const post = await Post.findById(postId);
      expect(post.comments).toHaveLength(1);
      expect(post.comments[0].content).toBe(commentData.content);
    });

    it('should validate comment content', async () => {
      const response = await request(app)
        .post(`/api/posts/${postId}/comment`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ content: '' })
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should limit comment length', async () => {
      const response = await request(app)
        .post(`/api/posts/${postId}/comment`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ content: 'a'.repeat(201) })
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });
  });

  describe('PUT /api/posts/:postId', () => {
    let postId;

    beforeEach(async () => {
      const post = await Post.create({
        content: 'Original content',
        user: testUserId,
        username: testUsername
      });
      postId = post._id;
    });

    it('should update own post', async () => {
      const updateData = {
        content: 'Updated content'
      };

      const response = await request(app)
        .put(`/api/posts/${postId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send(updateData)
        .expect(200);

      expect(response.body.content).toBe(updateData.content);
    });

    it('should not update another user\'s post', async () => {
      const otherUserId = '507f1f77bcf86cd799439022';
      const otherToken = jwt.sign(
        { userId: otherUserId, username: 'other' },
        process.env.JWT_SECRET
      );

      const response = await request(app)
        .put(`/api/posts/${postId}`)
        .set('Authorization', `Bearer ${otherToken}`)
        .send({ content: 'Hacked' })
        .expect(403);

      expect(response.body).toHaveProperty('error');
    });
  });

  describe('DELETE /api/posts/:postId', () => {
    let postId;

    beforeEach(async () => {
      const post = await Post.create({
        content: 'Test post',
        user: testUserId,
        username: testUsername
      });
      postId = post._id;
    });

    it('should delete own post', async () => {
      const response = await request(app)
        .delete(`/api/posts/${postId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.message).toBe('Post deleted successfully');

      // Verify deletion
      const post = await Post.findById(postId);
      expect(post).toBeNull();
    });

    it('should not delete another user\'s post', async () => {
      const otherUserId = '507f1f77bcf86cd799439022';
      const otherToken = jwt.sign(
        { userId: otherUserId, username: 'other' },
        process.env.JWT_SECRET
      );

      const response = await request(app)
        .delete(`/api/posts/${postId}`)
        .set('Authorization', `Bearer ${otherToken}`)
        .expect(403);

      expect(response.body).toHaveProperty('error');

      // Verify post still exists
      const post = await Post.findById(postId);
      expect(post).not.toBeNull();
    });
  });

  describe('GET /api/users/:userId/posts', () => {
    beforeEach(async () => {
      const posts = [];
      for (let i = 0; i < 5; i++) {
        posts.push({
          content: `Post ${i}`,
          user: testUserId,
          username: testUsername
        });
      }
      await Post.insertMany(posts);
    });

    it('should get user posts', async () => {
      const response = await request(app)
        .get(`/api/users/${testUserId}/posts`)
        .expect(200);

      expect(response.body.posts).toHaveLength(5);
      response.body.posts.forEach(post => {
        expect(post.user).toBe(testUserId);
      });
    });

    it('should return empty array for user with no posts', async () => {
      const otherUserId = '507f1f77bcf86cd799439022';
      const response = await request(app)
        .get(`/api/users/${otherUserId}/posts`)
        .expect(200);

      expect(response.body.posts).toHaveLength(0);
    });
  });
});