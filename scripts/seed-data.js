const { MongoClient } = require('mongodb');
const bcrypt = require('bcryptjs');
const { faker } = require('@faker-js/faker');

async function seedData() {
  console.log('🌱 Seeding sample data...');

  try {
    // Connect to auth database
    const authClient = new MongoClient('mongodb://localhost:27017/auth');
    await authClient.connect();
    const authDb = authClient.db();

    // Create test users
    const users = [];
    const salt = await bcrypt.genSalt(10);

    // Create main test user
    const testUser = {
      username: 'testuser',
      email: 'test@example.com',
      password: await bcrypt.hash('password123', salt),
      avatar: faker.image.avatar(),
      bio: faker.lorem.sentence(),
      followers: [],
      following: [],
      isOnline: false,
      lastSeen: new Date(),
      createdAt: new Date()
    };

    const result = await authDb.collection('users').insertOne(testUser);
    users.push({ ...testUser, _id: result.insertedId });

    // Create additional users
    for (let i = 0; i < 5; i++) {
      const user = {
        username: faker.internet.userName(),
        email: faker.internet.email(),
        password: await bcrypt.hash('password123', salt),
        avatar: faker.image.avatar(),
        bio: faker.lorem.sentence(),
        followers: [],
        following: [],
        isOnline: faker.datatype.boolean(),
        lastSeen: faker.date.recent(),
        createdAt: faker.date.past()
      };
      const result = await authDb.collection('users').insertOne(user);
      users.push({ ...user, _id: result.insertedId });
    }

    console.log(`  • Created ${users.length} users`);

    // Connect to posts database
    const postsClient = new MongoClient('mongodb://localhost:27018/posts');
    await postsClient.connect();
    const postsDb = postsClient.db();

    // Create posts
    const posts = [];
    for (let i = 0; i < 20; i++) {
      const user = users[Math.floor(Math.random() * users.length)];
      const post = {
        content: faker.lorem.paragraph(),
        image: faker.datatype.boolean() ? faker.image.url() : null,
        user: user._id,
        username: user.username,
        userAvatar: user.avatar,
        likes: [],
        comments: [],
        createdAt: faker.date.recent(7),
        updatedAt: faker.date.recent(7)
      };

      // Add some likes
      const numLikes = faker.number.int({ min: 0, max: users.length });
      for (let j = 0; j < numLikes; j++) {
        const likeUser = users[Math.floor(Math.random() * users.length)];
        if (!post.likes.includes(likeUser._id) && likeUser._id.toString() !== user._id.toString()) {
          post.likes.push(likeUser._id);
        }
      }

      // Add some comments
      const numComments = faker.number.int({ min: 0, max: 5 });
      for (let j = 0; j < numComments; j++) {
        const commentUser = users[Math.floor(Math.random() * users.length)];
        post.comments.push({
          user: commentUser._id,
          username: commentUser.username,
          userAvatar: commentUser.avatar,
          content: faker.lorem.sentence(),
          createdAt: faker.date.recent()
        });
      }

      const result = await postsDb.collection('posts').insertOne(post);
      posts.push({ ...post, _id: result.insertedId });
    }

    console.log(`  • Created ${posts.length} posts`);

    // Connect to notifications database
    const notifClient = new MongoClient('mongodb://localhost:27019/notifications');
    await notifClient.connect();
    const notifDb = notifClient.db();

    // Create notifications
    for (let i = 0; i < 30; i++) {
      const user = users[Math.floor(Math.random() * users.length)];
      const actor = users[Math.floor(Math.random() * users.length)];
      const post = posts[Math.floor(Math.random() * posts.length)];

      const notification = {
        userId: user._id,
        type: faker.helpers.arrayElement(['like', 'comment', 'follow']),
        actorId: actor._id,
        actorUsername: actor.username,
        actorAvatar: actor.avatar,
        targetId: post?._id,
        targetType: 'post',
        content: faker.helpers.arrayElement([
          `${actor.username} liked your post`,
          `${actor.username} commented on your post`,
          `${actor.username} started following you`
        ]),
        read: faker.datatype.boolean(),
        createdAt: faker.date.recent(3),
        expiresAt: faker.date.future()
      };

      await notifDb.collection('notifications').insertOne(notification);
    }

    console.log(`  • Created notifications`);

    await authClient.close();
    await postsClient.close();
    await notifClient.close();

    console.log('✅ Sample data seeded successfully');
    console.log('\n📝 Test Credentials:');
    console.log('   Email: test@example.com');
    console.log('   Password: password123');

  } catch (error) {
    console.error('❌ Error seeding data:', error);
  }
}

// Run if called directly
if (require.main === module) {
  seedData().catch(console.error);
}

module.exports = seedData;