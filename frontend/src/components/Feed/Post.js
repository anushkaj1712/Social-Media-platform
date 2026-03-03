import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { 
  FaHeart, 
  FaRegHeart, 
  FaComment, 
  FaShare, 
  FaBookmark, 
  FaRegBookmark,
  FaEllipsisH,
  FaTrash,
  FaEdit
} from 'react-icons/fa';
import { postsAPI } from '../../api';
import { useSocket } from '../../contexts/SocketContext';
import { formatDistanceToNow } from 'date-fns';
import { toast } from 'react-toastify';

const Post = ({ post, currentUser }) => {
  const [liked, setLiked] = useState(post.likes?.includes(currentUser?.id));
  const [likesCount, setLikesCount] = useState(post.likes?.length || 0);
  const [saved, setSaved] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState(post.comments || []);
  const [newComment, setNewComment] = useState('');
  const [showMenu, setShowMenu] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(post.content);
  const [loading, setLoading] = useState(false);
  
  const { socket, sendTypingStart, sendTypingStop } = useSocket();

  const handleLike = async () => {
    try {
      const newLikedState = !liked;
      setLiked(newLikedState);
      setLikesCount(prev => newLikedState ? prev + 1 : prev - 1);

      const response = await postsAPI.like(post._id);
      
      if (!response.data.liked) {
        setLiked(false);
        setLikesCount(prev => prev - 1);
      }
    } catch (error) {
      // Revert on error
      setLiked(!liked);
      setLikesCount(prev => liked ? prev - 1 : prev + 1);
      toast.error('Failed to like post');
    }
  };

  const handleComment = async (e) => {
    e.preventDefault();
    if (!newComment.trim()) return;

    try {
      const response = await postsAPI.comment(post._id, newComment);
      setComments(prev => [response.data, ...prev]);
      setNewComment('');
      toast.success('Comment added');
    } catch (error) {
      toast.error('Failed to add comment');
    }
  };

  const handleDelete = async () => {
    try {
      setLoading(true);
      await postsAPI.delete(post._id);
      toast.success('Post deleted');
      setShowDeleteModal(false);
      // Emit socket event for real-time update
      socket?.emit('post:deleted', post._id);
    } catch (error) {
      toast.error('Failed to delete post');
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = async () => {
    if (!editContent.trim() || editContent === post.content) {
      setIsEditing(false);
      return;
    }

    try {
      setLoading(true);
      const response = await postsAPI.update(post._id, { content: editContent });
      post.content = response.data.content;
      setIsEditing(false);
      toast.success('Post updated');
      
      // Emit socket event
      socket?.emit('post:updated', response.data);
    } catch (error) {
      toast.error('Failed to update post');
    } finally {
      setLoading(false);
    }
  };

  const handleShare = () => {
    navigator.clipboard.writeText(`${window.location.origin}/post/${post._id}`);
    toast.success('Link copied to clipboard');
  };

  const handleSave = () => {
    setSaved(!saved);
    toast.success(saved ? 'Post removed from saved' : 'Post saved');
  };

  const handleCommentTyping = (e) => {
    setNewComment(e.target.value);
    if (e.target.value) {
      sendTypingStart(post.user._id);
    } else {
      sendTypingStop(post.user._id);
    }
  };

  return (
    <>
      <article className="post-card fade-in">
        <div className="post-header">
          <div className="post-user">
            <img 
              src={post.userAvatar || 'https://via.placeholder.com/40'} 
              alt={post.username}
              className="post-avatar"
            />
            <div className="post-user-info">
              <Link to={`/profile/${post.user}`} className="post-username">
                {post.username}
              </Link>
              <span className="post-time">
                {formatDistanceToNow(new Date(post.createdAt), { addSuffix: true })}
              </span>
            </div>
          </div>

          {currentUser?.id === post.user && (
            <div className="post-menu-container">
              <button 
                className="post-menu-btn"
                onClick={() => setShowMenu(!showMenu)}
              >
                <FaEllipsisH />
              </button>
              
              {showMenu && (
                <div className="post-menu">
                  <button onClick={() => {
                    setIsEditing(true);
                    setShowMenu(false);
                  }}>
                    <FaEdit /> Edit
                  </button>
                  <button onClick={() => {
                    setShowDeleteModal(true);
                    setShowMenu(false);
                  }} className="delete">
                    <FaTrash /> Delete
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="post-content">
          {isEditing ? (
            <div className="post-edit">
              <textarea
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                maxLength={500}
                autoFocus
              />
              <div className="edit-actions">
                <button onClick={() => setIsEditing(false)}>Cancel</button>
                <button onClick={handleEdit} disabled={loading}>
                  {loading ? 'Saving...' : 'Save'}
                </button>
              </div>
            </div>
          ) : (
            <p>{post.content}</p>
          )}

          {post.image && (
            <div className="post-image-container">
              <img 
                src={post.image} 
                alt="Post content" 
                className="post-image"
                loading="lazy"
              />
            </div>
          )}
        </div>

        <div className="post-stats">
          <div className="stat-item">
            <span className="stat-count">{likesCount}</span>
            <span className="stat-label">likes</span>
          </div>
          <div className="stat-item">
            <span className="stat-count">{comments.length}</span>
            <span className="stat-label">comments</span>
          </div>
        </div>

        <div className="post-actions">
          <button 
            className={`action-btn ${liked ? 'liked' : ''}`}
            onClick={handleLike}
          >
            {liked ? <FaHeart /> : <FaRegHeart />}
            <span>Like</span>
          </button>
          
          <button 
            className="action-btn"
            onClick={() => setShowComments(!showComments)}
          >
            <FaComment />
            <span>Comment</span>
          </button>
          
          <button className="action-btn" onClick={handleShare}>
            <FaShare />
            <span>Share</span>
          </button>
          
          <button 
            className={`action-btn ${saved ? 'saved' : ''}`}
            onClick={handleSave}
          >
            {saved ? <FaBookmark /> : <FaRegBookmark />}
            <span>Save</span>
          </button>
        </div>

        {showComments && (
          <div className="post-comments">
            <form onSubmit={handleComment} className="comment-form">
              <input
                type="text"
                placeholder="Write a comment..."
                value={newComment}
                onChange={handleCommentTyping}
                onBlur={() => sendTypingStop(post.user._id)}
              />
              <button type="submit" disabled={!newComment.trim()}>
                Post
              </button>
            </form>

            <div className="comments-list">
              {comments.map(comment => (
                <div key={comment._id} className="comment-item">
                  <img 
                    src={comment.userAvatar || 'https://via.placeholder.com/30'} 
                    alt={comment.username}
                    className="comment-avatar"
                  />
                  <div className="comment-content">
                    <div className="comment-header">
                      <Link to={`/profile/${comment.user}`} className="comment-username">
                        {comment.username}
                      </Link>
                      <span className="comment-time">
                        {formatDistanceToNow(new Date(comment.createdAt), { addSuffix: true })}
                      </span>
                    </div>
                    <p className="comment-text">{comment.content}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </article>

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h3>Delete Post</h3>
            <p>Are you sure you want to delete this post? This action cannot be undone.</p>
            <div className="modal-actions">
              <button 
                className="cancel-btn"
                onClick={() => setShowDeleteModal(false)}
                disabled={loading}
              >
                Cancel
              </button>
              <button 
                className="delete-btn"
                onClick={handleDelete}
                disabled={loading}
              >
                {loading ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default Post;