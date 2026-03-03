import axios from 'axios';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:8080/api';

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // Handle token refresh
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        const refreshToken = localStorage.getItem('refreshToken');
        const response = await axios.post(`${API_URL}/auth/refresh`, {
          refreshToken
        });

        if (response.data.token) {
          localStorage.setItem('token', response.data.token);
          originalRequest.headers.Authorization = `Bearer ${response.data.token}`;
          return api(originalRequest);
        }
      } catch (refreshError) {
        // Refresh failed, redirect to login
        localStorage.removeItem('token');
        localStorage.removeItem('refreshToken');
        window.location.href = '/login';
      }
    }

    return Promise.reject(error);
  }
);

// Auth API
export const authAPI = {
  register: (userData) => api.post('/auth/register', userData),
  login: (credentials) => api.post('/auth/login', credentials),
  logout: () => api.post('/auth/logout'),
  verify: () => api.get('/auth/verify'),
  refresh: (refreshToken) => api.post('/auth/refresh', { refreshToken }),
  getUser: (userId) => api.get(`/auth/users/${userId}`),
  updateUser: (userId, data) => api.put(`/auth/users/${userId}`, data),
  follow: (userId) => api.post(`/auth/users/${userId}/follow`),
};

// Posts API
export const postsAPI = {
  create: (postData) => api.post('/posts', postData),
  getFeed: (page = 1) => api.get(`/posts/feed?page=${page}`),
  getPost: (postId) => api.get(`/posts/${postId}`),
  update: (postId, data) => api.put(`/posts/${postId}`, data),
  delete: (postId) => api.delete(`/posts/${postId}`),
  like: (postId) => api.post(`/posts/${postId}/like`),
  comment: (postId, content) => api.post(`/posts/${postId}/comment`, { content }),
  getUserPosts: (userId, page = 1) => api.get(`/users/${userId}/posts?page=${page}`),
  uploadImage: (formData) => api.post('/posts/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
};

// Notifications API
export const notificationsAPI = {
  getNotifications: () => api.get('/notifications'),
  markAsRead: (notificationIds) => api.post('/notifications/read', { notificationIds }),
  markAllAsRead: () => api.post('/notifications/read-all'),
};

export default api;