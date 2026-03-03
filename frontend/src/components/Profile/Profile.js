import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useSocket } from '../../contexts/SocketContext';
import { authAPI, postsAPI } from '../../api';
import Post from '../Feed/Post';
import { FaUserPlus, FaUserCheck, FaEdit, FaCamera } from 'react-icons/fa';
import { ThreeDots } from 'react-loader-spinner';
import { toast } from 'react-toastify';

const Profile = () => {
  const { userId } = useParams();
  const { user: currentUser, follow } = useAuth();
  const { isUserOnline } = useSocket();
  const [profile, setProfile] = useState(null);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isFollowing, setIsFollowing] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editBio, setEditBio] = useState('');
  const [activeTab, setActiveTab] = useState('posts');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);

  useEffect(() => {
    fetchProfile();
    return () => {
      setProfile(null);
      setPosts([]);
    };
  }, [userId]);

  const fetchProfile = async () => {
    try {
      setLoading(true);
      const response = await authAPI.getUser(userId);
      setProfile(response.data.user);
      setEditBio(response.data.user.bio || '');
      
      // Check if current user follows this profile
      if (currentUser) {
        setIsFollowing(response.data.user.followers?.includes(currentUser.id));
      }

      // Fetch user's posts
      const postsResponse = await postsAPI.getUserPosts(userId);
      setPosts(postsResponse.data.posts);
    } catch (error) {
      console.error('Fetch profile error:', error);
      toast.error('Failed to load profile');
    } finally {
      setLoading(false);
    }
  };

  const handleFollow = async () => {
    const result = await follow(userId);
    if (result.success) {
      setIsFollowing(result.following);
      setProfile(prev => ({
        ...prev,
        followers: result.following 
          ? [...(prev.followers || []), currentUser.id]
          : (prev.followers || []).filter(id => id !== currentUser.id)
      }));
    }
  };

  const handleUpdateBio = async () => {
    try {
      const response = await authAPI.updateUser(userId, { bio: editBio });
      setProfile(response.data.user);
      setIsEditing(false);
      toast.success('Bio updated successfully');
    } catch (error) {
      toast.error('Failed to update bio');
    }
  };

  const loadMorePosts = async () => {
    try {
      const response = await postsAPI.getUserPosts(userId, page + 1);
      setPosts(prev => [...prev, ...response.data.posts]);
      setHasMore(response.data.pagination.hasMore);
      setPage(prev => prev + 1);
    } catch (error) {
      console.error('Load more posts error:', error);
    }
  };

  if (loading) {
    return (
      <div className="loading-container">
        <ThreeDots color="#667eea" height={80} width={80} />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="error-container">
        <h2>User not found</h2>
      </div>
    );
  }

  const isOwnProfile = currentUser?.id === userId;

  return (
    <div className="profile-container">
      {/* Cover Photo */}
      <div className="profile-cover">
        <div className="profile-avatar-container">
          <img 
            src={profile.avatar || 'https://via.placeholder.com/150'} 
            alt={profile.username}
            className="profile-avatar"
          />
          {isOwnProfile && (
            <button className="change-avatar-btn">
              <FaCamera />
            </button>
          )}
        </div>
      </div>

      {/* Profile Info */}
      <div className="profile-info">
        <div className="profile-header">
          <div>
            <h1 className="profile-username">{profile.username}</h1>
            <div className="profile-status">
              <span className={`status-dot ${isUserOnline(userId) ? 'online' : 'offline'}`} />
              <span>{isUserOnline(userId) ? 'Online' : 'Offline'}</span>
            </div>
          </div>

          <div className="profile-actions">
            {isOwnProfile ? (
              <button className="edit-profile-btn">
                <FaEdit /> Edit Profile
              </button>
            ) : (
              <button 
                className={`follow-btn ${isFollowing ? 'following' : ''}`}
                onClick={handleFollow}
              >
                {isFollowing ? (
                  <>
                    <FaUserCheck /> Following
                  </>
                ) : (
                  <>
                    <FaUserPlus /> Follow
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Bio */}
        <div className="profile-bio">
          {isEditing ? (
            <div className="bio-edit">
              <textarea
                value={editBio}
                onChange={(e) => setEditBio(e.target.value)}
                placeholder="Tell us about yourself..."
                maxLength={200}
                rows={3}
              />
              <div className="bio-actions">
                <button onClick={() => setIsEditing(false)}>Cancel</button>
                <button onClick={handleUpdateBio}>Save</button>
              </div>
            </div>
          ) : (
            <p>{profile.bio || 'No bio yet'}</p>
          )}
        </div>

        {/* Stats */}
        <div className="profile-stats">
          <div className="stat">
            <span className="stat-value">{profile.following?.length || 0}</span>
            <span className="stat-label">Following</span>
          </div>
          <div className="stat">
            <span className="stat-value">{profile.followers?.length || 0}</span>
            <span className="stat-label">Followers</span>
          </div>
          <div className="stat">
            <span className="stat-value">{posts.length}</span>
            <span className="stat-label">Posts</span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="profile-tabs">
        <button 
          className={`tab ${activeTab === 'posts' ? 'active' : ''}`}
          onClick={() => setActiveTab('posts')}
        >
          Posts
        </button>
        <button 
          className={`tab ${activeTab === 'saved' ? 'active' : ''}`}
          onClick={() => setActiveTab('saved')}
        >
          Saved
        </button>
        <button 
          className={`tab ${activeTab === 'about' ? 'active' : ''}`}
          onClick={() => setActiveTab('about')}
        >
          About
        </button>
      </div>

      {/* Tab Content */}
      <div className="tab-content">
        {activeTab === 'posts' && (
          <div className="profile-posts">
            {posts.length === 0 ? (
              <div className="no-posts">
                <p>No posts yet</p>
              </div>
            ) : (
              <>
                {posts.map(post => (
                  <Post key={post._id} post={post} currentUser={currentUser} />
                ))}
                {hasMore && (
                  <button className="load-more-btn" onClick={loadMorePosts}>
                    Load More
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {activeTab === 'about' && (
          <div className="profile-about">
            <div className="about-section">
              <h3>Basic Information</h3>
              <div className="info-item">
                <strong>Username:</strong>
                <span>{profile.username}</span>
              </div>
              <div className="info-item">
                <strong>Email:</strong>
                <span>{profile.email}</span>
              </div>
              <div className="info-item">
                <strong>Joined:</strong>
                <span>{new Date(profile.createdAt).toLocaleDateString()}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Profile;