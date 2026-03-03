import React, { useState, useEffect, useCallback, useRef } from 'react';
import { postsAPI } from '../../api';
import Post from './Post';
import CreatePost from './CreatePost';
import { useAuth } from '../../contexts/AuthContext';
import { useSocket } from '../../contexts/SocketContext';
import { ThreeDots } from 'react-loader-spinner';
import { toast } from 'react-toastify';

const Feed = () => {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const { user } = useAuth();
  const { socket } = useSocket();
  const observer = useRef();
  const feedRef = useRef();

  const lastPostRef = useCallback(node => {
    if (loading || loadingMore) return;
    if (observer.current) observer.current.disconnect();
    
    observer.current = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting && hasMore) {
        setPage(prevPage => prevPage + 1);
      }
    });
    
    if (node) observer.current.observe(node);
  }, [loading, loadingMore, hasMore]);

  useEffect(() => {
    fetchPosts();
  }, []);

  useEffect(() => {
    if (page > 1) {
      fetchMorePosts();
    }
  }, [page]);

  useEffect(() => {
    if (!socket) return;

    socket.on('new-post', (newPost) => {
      setPosts(prev => [newPost, ...prev]);
      toast.info('New post available!');
    });

    socket.on('post:updated', (updatedPost) => {
      setPosts(prev => prev.map(post => 
        post._id === updatedPost._id ? updatedPost : post
      ));
    });

    socket.on('post:deleted', (postId) => {
      setPosts(prev => prev.filter(post => post._id !== postId));
    });

    return () => {
      socket.off('new-post');
      socket.off('post:updated');
      socket.off('post:deleted');
    };
  }, [socket]);

  const fetchPosts = async () => {
    try {
      setLoading(true);
      const response = await postsAPI.getFeed(1);
      setPosts(response.data.posts);
      setHasMore(response.data.pagination.hasMore);
    } catch (error) {
      console.error('Fetch posts error:', error);
      toast.error('Failed to load feed');
    } finally {
      setLoading(false);
    }
  };

  const fetchMorePosts = async () => {
    try {
      setLoadingMore(true);
      const response = await postsAPI.getFeed(page);
      setPosts(prev => [...prev, ...response.data.posts]);
      setHasMore(response.data.pagination.hasMore);
    } catch (error) {
      console.error('Fetch more posts error:', error);
      toast.error('Failed to load more posts');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchPosts();
    setRefreshing(false);
  };

  const handleScroll = () => {
    if (feedRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = feedRef.current;
      if (scrollTop + clientHeight >= scrollHeight - 100 && hasMore && !loadingMore) {
        setPage(prev => prev + 1);
      }
    }
  };

  if (loading) {
    return (
      <div className="loading-container">
        <ThreeDots color="#667eea" height={80} width={80} />
      </div>
    );
  }

  return (
    <div className="feed-container" ref={feedRef} onScroll={handleScroll}>
      <div className="feed-header">
        <h1>Home</h1>
        <button 
          className={`refresh-btn ${refreshing ? 'refreshing' : ''}`}
          onClick={handleRefresh}
          disabled={refreshing}
        >
          ↻
        </button>
      </div>

      <CreatePost user={user} onPostCreated={(newPost) => {
        setPosts(prev => [newPost, ...prev]);
      }} />

      <div className="posts-container">
        {posts.length === 0 ? (
          <div className="no-posts">
            <img src="/empty-feed.svg" alt="No posts" />
            <h3>No posts yet</h3>
            <p>Follow some users or create your first post!</p>
          </div>
        ) : (
          posts.map((post, index) => {
            if (posts.length === index + 1) {
              return (
                <div ref={lastPostRef} key={post._id}>
                  <Post post={post} currentUser={user} />
                </div>
              );
            } else {
              return <Post key={post._id} post={post} currentUser={user} />;
            }
          })
        )}

        {loadingMore && (
          <div className="loading-more">
            <ThreeDots color="#667eea" height={40} width={40} />
          </div>
        )}

        {!hasMore && posts.length > 0 && (
          <div className="no-more-posts">
            <p>You've reached the end! 🎉</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default Feed;