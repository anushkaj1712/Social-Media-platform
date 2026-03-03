import React, { useState, useRef } from 'react';
import { FaImage, FaTimes, FaSpinner } from 'react-icons/fa';
import { postsAPI } from '../../api';
import { useSocket } from '../../contexts/SocketContext';
import { toast } from 'react-toastify';

const CreatePost = ({ user, onPostCreated }) => {
  const [content, setContent] = useState('');
  const [image, setImage] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef(null);
  const { socket } = useSocket();

  const handleImageChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    // Validate file
    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image size should be less than 5MB');
      return;
    }

    setImage(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const removeImage = () => {
    setImage(null);
    setImagePreview('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const uploadImage = async () => {
    if (!image) return null;

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('image', image);

      const response = await postsAPI.uploadImage(formData);
      return response.data.imageUrl;
    } catch (error) {
      console.error('Upload error:', error);
      toast.error('Failed to upload image');
      return null;
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!content.trim() && !image) {
      toast.error('Please add some content or an image');
      return;
    }

    setSubmitting(true);

    try {
      let imageUrl = null;
      if (image) {
        imageUrl = await uploadImage();
        if (!imageUrl) {
          setSubmitting(false);
          return;
        }
      }

      const response = await postsAPI.create({
        content: content.trim(),
        image: imageUrl,
        userAvatar: user.avatar,
        username: user.username
      });

      // Clear form
      setContent('');
      removeImage();
      
      // Notify parent
      onPostCreated(response.data);
      
      // Emit socket event for real-time update
      socket?.emit('new-post', response.data);
      
      toast.success('Post created successfully!');
    } catch (error) {
      console.error('Create post error:', error);
      toast.error('Failed to create post');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="create-post-card">
      <div className="create-post-header">
        <img 
          src={user.avatar || 'https://via.placeholder.com/40'} 
          alt={user.username}
          className="user-avatar"
        />
        <span className="user-name">{user.username}</span>
      </div>

      <form onSubmit={handleSubmit}>
        <textarea
          className="post-input"
          placeholder="What's on your mind?"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          maxLength={500}
          rows={3}
        />

        {imagePreview && (
          <div className="image-preview-container">
            <img 
              src={imagePreview} 
              alt="Preview" 
              className="image-preview"
            />
            <button 
              type="button"
              className="remove-image"
              onClick={removeImage}
            >
              <FaTimes />
            </button>
          </div>
        )}

        <div className="post-actions">
          <div className="post-tools">
            <button
              type="button"
              className="tool-btn"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading || submitting}
            >
              <FaImage />
              <span>Photo</span>
            </button>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleImageChange}
              accept="image/*"
              style={{ display: 'none' }}
            />
          </div>

          <button
            type="submit"
            className="submit-btn"
            disabled={(!content.trim() && !image) || submitting || uploading}
          >
            {submitting || uploading ? (
              <>
                <FaSpinner className="spinning" />
                {uploading ? 'Uploading...' : 'Posting...'}
              </>
            ) : (
              'Post'
            )}
          </button>
        </div>

        <div className="post-counter">
          <span className={content.length > 450 ? 'warning' : ''}>
            {content.length}/500
          </span>
        </div>
      </form>
    </div>
  );
};

export default CreatePost;