const request = require('supertest');
const { MongoClient } = require('mongodb');

describe('API Integration Tests', () => {
  let authToken;
  let refreshToken;
  let testUser;
  let testPostId;
  let testCommentId;

  beforeAll(async () => {
    // Connect to test database
    const client = await MongoClient.connect('mongodb://localhost:27017/test');
    const db = client.db();

    // Clean up test data
    await db.collection('users').deleteMany({});
    await db.collection('posts').deleteMany({});
    await db.collection('notifications').deleteMany({});

    await client.close();
  });

  describe('Authentication Flow', () => {
    it('should complete full authentication flow', async () => {
      // 1. Register
      const registerRes = await request('http://localhost:8080')
        .post('/api/auth/register')
        .send({
          username: 'integrationuser',
          email: 'integration@test.com',
          password: 'Password123'
        });

      expect(registerRes.status).toBe(201);
      expect(registerRes.body).toHaveProperty('token');
      expect(registerRes.body).toHaveProperty('refreshToken');
      expect(registerRes.body.user.username).toBe('integrationuser');

      // Store tokens
      authToken = registerRes.body.token;
      refreshToken = registerRes.body.refreshToken;
      testUser = registerRes.body.user;

      // 2. Login with same credentials
      const loginRes = await request('http://localhost:8080')
        .post('/api/auth/login')
        .send({
          email: 'integration@test.com',
          password: 'Password123'
        });

      expect(loginRes.status).toBe(200);
      expect(loginRes.body).toHaveProperty('token');
      expect(loginRes.body.user.email).toBe('integration@test.com');

      // 3. Verify token
      const verifyRes = await request('http://localhost:8080')
        .get('/api/auth/verify')
        .set('Authorization', `Bearer ${authToken}`);

      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.user.id).toBe(testUser.id);

      // 4. Refresh token
      const refreshRes = await request('http://localhost:8080')
        .post('/api/auth/refresh')
        .send({ refreshToken });

      expect(refreshRes.status).toBe(200);
      expect(refreshRes.body).toHaveProperty('token');
      
      // Update token
      authToken = refreshRes.body.token;
    });
  });

  describe('Post CRUD Operations', () => {
    it('should create, read, update, and delete a post', async () => {
      // 1. Create post
      const createRes = await request('http://localhost:8080')
        .post('/api/posts')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          content: 'Test post content',
          image: 'https://test.com/image.jpg'
        });

      expect(createRes.status).toBe(201);
      expect(createRes.body.content).toBe('Test post content');
      expect(createRes.body.user).toBe(testUser.id);
      
      testPostId = createRes.body._id;

      // 2. Get post by ID
      const getRes = await request('http://localhost:8080')
        .get(`/api/posts/${testPostId}`);

      expect(getRes.status).toBe(200);
      expect(getRes.body._id).toBe(testPostId);
      expect(getRes.body.content).toBe('Test post content');

      // 3. Update post
      const updateRes = await request('http://localhost:8080')
        .put(`/api/posts/${testPostId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          content: 'Updated test content'
        });

      expect(updateRes.status).toBe(200);
      expect(updateRes.body.content).toBe('Updated test content');

      // 4. Delete post
      const deleteRes = await request('http://localhost:8080')
        .delete(`/api/posts/${testPostId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(deleteRes.status).toBe(200);
      expect(deleteRes.body.message).toBe('Post deleted successfully');
    });

    it('should handle post interactions (likes and comments)', async () => {
      // Create a post first
      const createRes = await request('http://localhost:8080')
        .post('/api/posts')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          content: 'Post for interactions'
        });

      testPostId = createRes.body._id;

      // 1. Like post
      const likeRes = await request('http://localhost:8080')
        .post(`/api/posts/${testPostId}/like`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(likeRes.status).toBe(200);
      expect(likeRes.body.liked).toBe(true);
      expect(likeRes.body.likesCount).toBe(1);

      // 2. Unlike post
      const unlikeRes = await request('http://localhost:8080')
        .post(`/api/posts/${testPostId}/like`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(unlikeRes.status).toBe(200);
      expect(unlikeRes.body.liked).toBe(false);
      expect(unlikeRes.body.likesCount).toBe(0);

      // 3. Add comment
      const commentRes = await request('http://localhost:8080')
        .post(`/api/posts/${testPostId}/comment`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          content: 'Test comment'
        });

      expect(commentRes.status).toBe(201);
      expect(commentRes.body.content).toBe('Test comment');
      expect(commentRes.body.username).toBe('integrationuser');
      
      testCommentId = commentRes.body._id;

      // 4. Verify comment on post
      const getPostRes = await request('http://localhost:8080')
        .get(`/api/posts/${testPostId}`);

      expect(getPostRes.status).toBe(200);
      expect(getPostRes.body.comments).toHaveLength(1);
      expect(getPostRes.body.comments[0].content).toBe('Test comment');
    });
  });

  describe('Feed and Timeline', () => {
    let secondUserToken;
    let secondUserId;

    beforeAll(async () => {
      // Create second user for follow tests
      const registerRes = await request('http://localhost:8080')
        .post('/api/auth/register')
        .send({
          username: 'seconduser',
          email: 'second@test.com',
          password: 'Password123'
        });

      secondUserToken = registerRes.body.token;
      secondUserId = registerRes.body.user.id;
    });

    it('should get feed with pagination', async () => {
      // Create multiple posts
      for (let i = 0; i < 15; i++) {
        await request('http://localhost:8080')
          .post('/api/posts')
          .set('Authorization', `Bearer ${authToken}`)
          .send({
            content: `Test post ${i}`
          });
      }

      // Get first page
      const feedRes1 = await request('http://localhost:8080')
        .get('/api/posts/feed?page=1&limit=10')
        .set('Authorization', `Bearer ${authToken}`);

      expect(feedRes1.status).toBe(200);
      expect(feedRes1.body.posts).toHaveLength(10);
      expect(feedRes1.body.pagination.currentPage).toBe(1);
      expect(feedRes1.body.pagination.hasMore).toBe(true);

      // Get second page
      const feedRes2 = await request('http://localhost:8080')
        .get('/api/posts/feed?page=2&limit=10')
        .set('Authorization', `Bearer ${authToken}`);

      expect(feedRes2.status).toBe(200);
      expect(feedRes2.body.posts).toHaveLength(5);
      expect(feedRes2.body.pagination.currentPage).toBe(2);
      expect(feedRes2.body.pagination.hasMore).toBe(false);
    });

    it('should handle user following and get following feed', async () => {
      // 1. Follow second user
      const followRes = await request('http://localhost:8080')
        .post(`/api/auth/users/${secondUserId}/follow`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ userId: testUser.id });

      expect(followRes.status).toBe(200);
      expect(followRes.body.following).toBe(true);

      // 2. Second user creates a post
      await request('http://localhost:8080')
        .post('/api/posts')
        .set('Authorization', `Bearer ${secondUserToken}`)
        .send({
          content: 'Post from followed user'
        });

      // 3. Get feed should include followed user's post
      const feedRes = await request('http://localhost:8080')
        .get('/api/posts/feed')
        .set('Authorization', `Bearer ${authToken}`);

      expect(feedRes.status).toBe(200);
      const followedPost = feedRes.body.posts.find(
        p => p.username === 'seconduser'
      );
      expect(followedPost).toBeDefined();
      expect(followedPost.content).toBe('Post from followed user');

      // 4. Unfollow
      const unfollowRes = await request('http://localhost:8080')
        .post(`/api/auth/users/${secondUserId}/follow`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ userId: testUser.id });

      expect(unfollowRes.status).toBe(200);
      expect(unfollowRes.body.following).toBe(false);
    });
  });

  describe('User Profile', () => {
    it('should get user profile with posts', async () => {
      const profileRes = await request('http://localhost:8080')
        .get(`/api/auth/users/${testUser.id}`);

      expect(profileRes.status).toBe(200);
      expect(profileRes.body.user.username).toBe('integrationuser');
      expect(profileRes.body.user.email).toBe('integration@test.com');
      expect(profileRes.body.posts).toBeDefined();
    });

    it('should update user profile', async () => {
      const updateRes = await request('http://localhost:8080')
        .put(`/api/auth/users/${testUser.id}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          bio: 'Updated bio text',
          avatar: 'https://test.com/new-avatar.jpg'
        });

      expect(updateRes.status).toBe(200);
      expect(updateRes.body.user.bio).toBe('Updated bio text');
      expect(updateRes.body.user.avatar).toBe('https://test.com/new-avatar.jpg');
    });
  });

  describe('Notifications', () => {
    it('should receive notifications for interactions', async () => {
      // Create a post as first user
      const postRes = await request('http://localhost:8080')
        .post('/api/posts')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          content: 'Post for notifications'
        });

      const postId = postRes.body._id;

      // Second user likes the post
      await request('http://localhost:8080')
        .post(`/api/posts/${postId}/like`)
        .set('Authorization', `Bearer ${secondUserToken}`);

      // Wait for notification to be processed
      await new Promise(resolve => setTimeout(resolve, 1000));

      // Get notifications for first user
      const notifRes = request("http://localhost:8080)"
          .get('/api/notifications')
          .set('Authorization', `Bearer ${authToken}`));

      expect(notifRes.status).toBe(200);
      expect(notifRes.body.notifications.length).toBeGreaterThan(0);
      
      const likeNotification = notifRes.body.notifications.find(
        n => n.type === 'like' && n.targetId === postId
      );
      expect(likeNotification).toBeDefined();
      expect(likeNotification.actorUsername).toBe('seconduser');

      // Mark notification as read
      const markRes = await request('http://localhost:8080')
        .post('/api/notifications/read')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          notificationIds: [likeNotification.id]
        });

      expect(markRes.status).toBe(200);
    });
  });

  describe('Search', () => {
    it('should search for users', async () => {
      const searchRes = await request('http://localhost:8080')
        .get('/api/auth/search/integration')
        .set('Authorization', `Bearer ${authToken}`);

      expect(searchRes.status).toBe(200);
      expect(searchRes.body.length).toBeGreaterThan(0);
      expect(searchRes.body[0].username).toContain('integration');
    });

    it('should return empty array for no matches', async () => {
      const searchRes = await request('http://localhost:8080')
        .get('/api/auth/search/nonexistentuser123456')
        .set('Authorization', `Bearer ${authToken}`);

      expect(searchRes.status).toBe(200);
      expect(searchRes.body).toHaveLength(0);
    });
  });

  describe('Error Handling', () => {
    it('should handle rate limiting', async () => {
      const requests = [];
      for (let i = 0; i < 20; i++) {
        requests.push(
          request('http://localhost:8080')
            .get('/api/auth/verify')
            .set('Authorization', `Bearer ${authToken}`)
        );
      }

      const responses = await Promise.all(requests);
      const tooManyRequests = responses.some(r => r.status === 429);
      expect(tooManyRequests).toBe(true);
    });

    it('should return 404 for non-existent routes', async () => {
      const res = await request('http://localhost:8080')
        .get('/api/nonexistent-route');

      expect(res.status).toBe(404);
    });

    it('should handle malformed JSON', async () => {
      const res = await request('http://localhost:8080')
        .post('/api/auth/login')
        .set('Content-Type', 'application/json')
        .send('{malformed json');

      expect(res.status).toBe(400);
    });
  });

  afterAll(async () => {
    // Clean up test database
    const client = await MongoClient.connect('mongodb://localhost:27017/test');
    const db = client.db();

    await db.collection('users').deleteMany({});
    await db.collection('posts').deleteMany({});
    await db.collection('notifications').deleteMany({});

    await client.close();
  });
});