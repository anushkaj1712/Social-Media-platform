import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { 
  FaHome, 
  FaPlusCircle, 
  FaUser, 
  FaSignOutAlt,
  FaBell,
  FaSearch,
  FaBars
} from 'react-icons/fa';
import { useAuth } from '../../contexts/AuthContext';
import { useSocket } from '../../contexts/SocketContext';
import Notifications from '../Notifications/Notifications';

const Navbar = () => {
  const { user, logout } = useAuth();
  const { unreadCount } = useSocket();
  const navigate = useNavigate();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showMobileMenu, setShowMobileMenu] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleSearch = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/search?q=${encodeURIComponent(searchQuery)}`);
      setSearchQuery('');
      setShowMobileMenu(false);
    }
  };

  const navItems = [
    { to: '/', icon: FaHome, label: 'Home' },
    { to: '/create', icon: FaPlusCircle, label: 'Create' },
    { to: `/profile/${user?.id}`, icon: FaUser, label: 'Profile' },
  ];

  return (
    <nav className="navbar">
      <div className="nav-container">
        <div className="nav-left">
          <Link to="/" className="nav-logo">
            📱 SocialConnect
          </Link>

          <form onSubmit={handleSearch} className="nav-search">
            <input
              type="text"
              placeholder="Search users..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="search-input"
            />
            <button type="submit" className="search-btn">
              <FaSearch />
            </button>
          </form>
        </div>

        {user ? (
          <>
            <div className="nav-menu desktop">
              {navItems.map(({ to, icon: Icon, label }) => (
                <Link key={to} to={to} className="nav-item">
                  <Icon />
                  <span>{label}</span>
                </Link>
              ))}
              <Notifications />
              <button onClick={handleLogout} className="nav-item logout-btn">
                <FaSignOutAlt />
                <span>Logout</span>
              </button>
            </div>

            <div className="nav-menu mobile">
              <button 
                className="mobile-menu-btn"
                onClick={() => setShowMobileMenu(!showMobileMenu)}
              >
                <FaBars />
                {unreadCount > 0 && (
                  <span className="badge">{unreadCount}</span>
                )}
              </button>

              {showMobileMenu && (
                <div className="mobile-menu-dropdown">
                  {navItems.map(({ to, icon: Icon, label }) => (
                    <Link 
                      key={to} 
                      to={to} 
                      className="mobile-nav-item"
                      onClick={() => setShowMobileMenu(false)}
                    >
                      <Icon />
                      <span>{label}</span>
                    </Link>
                  ))}
                  <div className="mobile-nav-item">
                    <Notifications />
                  </div>
                  <button 
                    onClick={handleLogout} 
                    className="mobile-nav-item logout-btn"
                  >
                    <FaSignOutAlt />
                    <span>Logout</span>
                  </button>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="nav-menu">
            <Link to="/login" className="nav-item">Login</Link>
            <Link to="/register" className="nav-item register">Register</Link>
          </div>
        )}
      </div>
    </nav>
  );
};

export default Navbar;