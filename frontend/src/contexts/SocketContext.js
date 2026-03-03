import React, { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { toast } from 'react-toastify';

const SocketContext = createContext();

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
};

export const SocketProvider = ({ children }) => {
  const [socket, setSocket] = useState(null);
  const [onlineUsers, setOnlineUsers] = useState(new Set());
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const { user, isAuthenticated } = useAuth();

  useEffect(() => {
    if (!isAuthenticated || !user) {
      if (socket) {
        socket.disconnect();
        setSocket(null);
      }
      return;
    }

    const WS_URL = process.env.REACT_APP_WS_URL || 'ws://localhost:5004';
    const token = localStorage.getItem('token');

    const newSocket = io(WS_URL, {
      auth: { token },
      transports: ['websocket'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      reconnectionAttempts: 5
    });

    newSocket.on('connect', () => {
      console.log('🔌 Connected to WebSocket server');
    });

    newSocket.on('disconnect', (reason) => {
      console.log('🔌 Disconnected from WebSocket:', reason);
    });

    newSocket.on('connect_error', (error) => {
      console.error('WebSocket connection error:', error);
    });

    newSocket.on('notification', (notification) => {
      setNotifications(prev => [notification, ...prev]);
      setUnreadCount(prev => prev + 1);
      
      // Show toast for new notification
      toast.info(notification.content, {
        position: 'top-right',
        autoClose: 5000
      });
    });

    newSocket.on('user:status', ({ userId, isOnline }) => {
      setOnlineUsers(prev => {
        const newSet = new Set(prev);
        if (isOnline) {
          newSet.add(userId);
        } else {
          newSet.delete(userId);
        }
        return newSet;
      });
    });

    newSocket.on('typing:start', ({ userId, username }) => {
      // Handle typing indicator
      console.log(`${username} is typing...`);
    });

    newSocket.on('typing:stop', ({ userId }) => {
      // Handle typing stopped
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [isAuthenticated, user]);

  const emit = (event, data) => {
    if (socket) {
      socket.emit(event, data);
    }
  };

  const on = (event, callback) => {
    if (socket) {
      socket.on(event, callback);
    }
  };

  const off = (event, callback) => {
    if (socket) {
      socket.off(event, callback);
    }
  };

  const markNotificationsAsRead = (notificationIds) => {
    if (socket) {
      socket.emit('notifications:read', { notificationIds });
      setUnreadCount(prev => Math.max(0, prev - notificationIds.length));
    }
  };

  const markAllAsRead = () => {
    if (socket) {
      socket.emit('notifications:readAll');
      setUnreadCount(0);
    }
  };

  const sendTypingStart = (targetUserId) => {
    emit('typing:start', { targetUserId });
  };

  const sendTypingStop = (targetUserId) => {
    emit('typing:stop', { targetUserId });
  };

  const value = {
    socket,
    onlineUsers,
    notifications,
    unreadCount,
    emit,
    on,
    off,
    markNotificationsAsRead,
    markAllAsRead,
    sendTypingStart,
    sendTypingStop,
    isUserOnline: (userId) => onlineUsers.has(userId)
  };

  return (
    <SocketContext.Provider value={value}>
      {children}
    </SocketContext.Provider>
  );
};