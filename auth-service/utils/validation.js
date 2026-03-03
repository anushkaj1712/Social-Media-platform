const validateEmail = (email) => {
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return re.test(email);
  };
  
  const validatePassword = (password) => {
    // At least 8 characters, 1 uppercase, 1 lowercase, 1 number
    const re = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[a-zA-Z\d]{8,}$/;
    return re.test(password);
  };
  
  const validateUsername = (username) => {
    // 3-20 characters, alphanumeric and underscore
    const re = /^[a-zA-Z0-9_]{3,20}$/;
    return re.test(username);
  };
  
  const validateRegistration = (req, res, next) => {
    const { username, email, password } = req.body;
    const errors = [];
  
    if (!validateUsername(username)) {
      errors.push('Username must be 3-20 characters and contain only letters, numbers, and underscores');
    }
  
    if (!validateEmail(email)) {
      errors.push('Invalid email format');
    }
  
    if (!validatePassword(password)) {
      errors.push('Password must be at least 8 characters with 1 uppercase, 1 lowercase, and 1 number');
    }
  
    if (errors.length > 0) {
      return res.status(400).json({ errors });
    }
  
    next();
  };
  
  const validateLogin = (req, res, next) => {
    const { email, password } = req.body;
    const errors = [];
  
    if (!email || !validateEmail(email)) {
      errors.push('Valid email is required');
    }
  
    if (!password || password.length < 6) {
      errors.push('Password is required');
    }
  
    if (errors.length > 0) {
      return res.status(400).json({ errors });
    }
  
    next();
  };
  
  module.exports = {
    validateEmail,
    validatePassword,
    validateUsername,
    validateRegistration,
    validateLogin
  };