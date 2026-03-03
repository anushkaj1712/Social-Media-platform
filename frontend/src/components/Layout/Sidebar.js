import React from 'react';
import { Link } from 'react-router-dom';
import { FaUsers, FaFire, FaClock, FaBookmark } from 'react-icons/fa';
import { useAuth } from '../../contexts/AuthContext';
import { useSocket } from '../../contexts/SocketContext';

const Sidebar = () => {
  const { user } = useAuth();
  const { onlineUsers } = useSocket();

  const trendingTopics = [
    { tag: '#technology', posts: '12.5k' },
    { tag: '#travel', posts: '8.2k' },
    { tag: '#food', posts: '6.9k' },
    { tag: '#fitness', posts: '5.4k' },
    { tag: '#art', posts: '4.8k' },
  ];

  const suggestedUsers = [
    { id: 1, username: 'johndoe', avatar: 'https://i.pravatar.cc/150?img=1' },
    { id: 2, username: 'janedoe', avatar: 'https://i.pravatar.cc/150?img=2' },
    { id: 3, username: 'bobsmith', avatar: 'https://i.pravatar.cc/150?img=3' },
  ];

  return (
    <aside className="sidebar">
      {/* User Profile Card */}
      {user && (
        <div className="sidebar-card">
          <div className="user-profile-mini">
            <img 
              src={user.avatar || 'https://via.placeholder.com/50'} 
              alt={user.username}
              className="avatar"
            />
            <div className="user-info">
              <h3>{user.username}</h3>
              <span className={`status ${onlineUsers.has(user.id) ? 'online' : 'offline'}`}>
                {onlineUsers.has(user.id) ? 'Online' : 'Offline'}
              </span>
            </div>
          </div>
          <div className="user-stats">
            <div className="stat">
              <span className="stat-value">{user.following || 0}</span>
              <span className="stat-label">Following</span>
            </div>
            <div className="stat">
              <span className="stat-value">{user.followers || 0}</span>
              <span className="stat-label">Followers</span>
            </div>
          </div>
        </div>
      )}

      {/* Navigation Links */}
      <div className="sidebar-card">
        <h3>Discover</h3>
        <div className="nav-links">
          <Link to="/feed" className="nav-link">
            <FaFire />
            <span>Popular</span>
          </Link>
          <Link to="/latest" className="nav-link">
            <FaClock />
            <span>Latest</span>
          </Link>
          <Link to="/saved" className="nav-link">
            <FaBookmark />
            <span>Saved</span>
          </Link>
          <Link to="/people" className="nav-link">
            <FaUsers />
            <span>People</span>
          </Link>
        </div>
      </div>

      {/* Trending Topics */}
      <div className="sidebar-card">
        <h3>Trending Topics</h3>
        <div className="trending-list">
          {trendingTopics.map((topic, index) => (
            <Link key={index} to={`/search?q=${topic.tag}`} className="trending-item">
              <span className="trending-tag">{topic.tag}</span>
              <span className="trending-count">{topic.posts} posts</span>
            </Link>
          ))}
        </div>
      </div>

      {/* Suggested Users */}
      <div className="sidebar-card">
        <h3>Suggested for you</h3>
        <div className="suggested-list">
          {suggestedUsers.map(user => (
            <Link key={user.id} to={`/profile/${user.id}`} className="suggested-item">
              <img src={user.avatar} alt={user.username} className="suggested-avatar" />
              <span className="suggested-username">{user.username}</span>
            </Link>
          ))}
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;