import React, { useState, useEffect, useRef } from 'react';
import { FaBell, FaHeart, FaComment, FaUserPlus, FaAt } from 'react-icons/fa';
import { useSocket } from '../../contexts/SocketContext';
import { formatDistanceToNow } from 'date-fns';
import { Link } from 'react-router-dom';
import { notificationsAPI } from '../../api';

const Notifications = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const dropdownRef = useRef(null);
  const { socket, markNotificationsAsRead, markAllAsRead } = useSocket();

  useEffect(() => {
    fetchNotifications();
    
    // Handle click outside
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!socket) return;

    socket.on('notification', handleNewNotification);
    socket.on('notification:readConfirmed', handleReadConfirmed);

    return () => {
      socket.off('notification');
      socket.off('notification:readConfirmed');
    };
  }, [socket]);

  const fetchNotifications = async () => {
    try {
      setLoading(true);
      const response = await notificationsAPI.getNotifications();
      setNotifications(response.data.notifications);
      setUnreadCount(response.data.unreadCount);
    } catch (error) {
      console.error('Fetch notifications error:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleNewNotification = (notification) => {
    setNotifications(prev => [notification, ...prev]);
    setUnreadCount(prev => prev + 1);
  };

  const handleReadConfirmed = ({ notificationId }) => {
    setNotifications(prev =>
      prev.map(n =>
        n.id === notificationId ? { ...n, read: true } : n
      )
    );
  };

  const handleNotificationClick = async (notification) => {
    if (!notification.read) {
      markNotificationsAsRead([notification.id]);
      setUnreadCount(prev => prev - 1);
    }
    setIsOpen(false);
  };

  const handleMarkAllAsRead = async () => {
    markAllAsRead();
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    setUnreadCount(0);
  };

  const getNotificationIcon = (type) => {
    switch (type) {
      case 'like':
        return <FaHeart className="notification-icon like" />;
      case 'comment':
        return <FaComment className="notification-icon comment" />;
      case 'follow':
        return <FaUserPlus className="notification-icon follow" />;
      case 'mention':
        return <FaAt className="notification-icon mention" />;
      default:
        return <FaBell className="notification-icon default" />;
    }
  };

  const getNotificationLink = (notification) => {
    switch (notification.type) {
      case 'like':
      case 'comment':
        return `/post/${notification.targetId}`;
      case 'follow':
        return `/profile/${notification.actorId}`;
      default:
        return '#';
    }
  };

  return (
    <div className="notifications-container" ref={dropdownRef}>
      <button 
        className="notifications-trigger"
        onClick={() => setIsOpen(!isOpen)}
      >
        <FaBell />
        {unreadCount > 0 && (
          <span className="notification-badge">{unreadCount}</span>
        )}
      </button>

      {isOpen && (
        <div className="notifications-dropdown">
          <div className="notifications-header">
            <h3>Notifications</h3>
            {unreadCount > 0 && (
              <button 
                className="mark-all-read"
                onClick={handleMarkAllAsRead}
              >
                Mark all as read
              </button>
            )}
          </div>

          <div className="notifications-list">
            {loading ? (
              <div className="notifications-loading">Loading...</div>
            ) : notifications.length === 0 ? (
              <div className="no-notifications">
                <p>No notifications yet</p>
              </div>
            ) : (
              notifications.map(notification => (
                <Link
                  key={notification.id}
                  to={getNotificationLink(notification)}
                  className={`notification-item ${!notification.read ? 'unread' : ''}`}
                  onClick={() => handleNotificationClick(notification)}
                >
                  <div className="notification-avatar">
                    {getNotificationIcon(notification.type)}
                  </div>
                  <div className="notification-content">
                    <p className="notification-text">
                      <strong>{notification.actorUsername}</strong>{' '}
                      {notification.content}
                    </p>
                    <span className="notification-time">
                      {formatDistanceToNow(new Date(notification.timestamp), { addSuffix: true })}
                    </span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Notifications;