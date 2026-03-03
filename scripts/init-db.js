const { MongoClient } = require('mongodb');
const bcrypt = require('bcryptjs');

const databases = [
  { uri: 'mongodb://localhost:27017/auth', name: 'auth' },
  { uri: 'mongodb://localhost:27018/posts', name: 'posts' },
  { uri: 'mongodb://localhost:27019/notifications', name: 'notifications' }
];

async function initializeDatabase() {
  console.log('🗄️  Initializing databases...');

  for (const db of databases) {
    try {
      const client = new MongoClient(db.uri);
      await client.connect();
      console.log(`✅ Connected to ${db.name} database`);

      const database = client.db();

      // Create indexes based on database type
      switch (db.name) {
        case 'auth':
          await createAuthIndexes(database);
          break;
        case 'posts':
          await createPostIndexes(database);
          break;
        case 'notifications':
          await createNotificationIndexes(database);
          break;
      }

      await client.close();
      console.log(`✅ Initialized ${db.name} database`);
    } catch (error) {
      console.error(`❌ Error initializing ${db.name} database:`, error.message);
    }
  }

  console.log('✅ Database initialization complete');
}

async function createAuthIndexes(db) {
  const users = db.collection('users');

  // Create indexes
  await users.createIndex({ email: 1 }, { unique: true });
  await users.createIndex { username: 1 }, { unique: true });
  await users.createIndex({ createdAt: -1 });

  console.log('  • Auth indexes created');
}

async function createPostIndexes(db) {
  const posts = db.collection('posts');

  await posts.createIndex({ user: 1, createdAt: -1 });
  await posts.createIndex({ createdAt: -1 });
  await posts.createIndex({ 'comments.user': 1 });

  console.log('  • Post indexes created');
}

async function createNotificationIndexes(db) {
  const notifications = db.collection('notifications');

  await notifications.createIndex({ userId: 1, createdAt: -1 });
  await notifications.createIndex({ userId: 1, read: 1 });
  await notifications.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });

  console.log('  • Notification indexes created');
}

// Run if called directly
if (require.main === module) {
  initializeDatabase().catch(console.error);
}

module.exports = initializeDatabase;