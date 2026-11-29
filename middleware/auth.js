import jwt from 'jsonwebtoken';
import Admin from '../models/Admin.js';
import Session from '../models/Session.js';
import User from '../models/User.js';

export const protect = async (req, res, next) => {
  let token;

  // 1. Check Authorization headers
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  // 2. Fallback to reading cookies if needed
  if (!token && req.headers.cookie) {
    const cookieToken = req.headers.cookie
      .split(';')
      .find(c => c.trim().startsWith('token='));
    if (cookieToken) {
      token = cookieToken.split('=')[1];
    }
  }

  // 3. Fallback to reading from query parameters (commonly for file exports/downloads)
  if (!token && req.query && req.query.token) {
    token = req.query.token;
  }

  if (!token) {
    return res.status(401).json({ message: 'Not authorized, security token missing.' });
  }

  try {
    // Verify token statelessly
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (!decoded.sessionId) {
      return res.status(401).json({ message: 'Not authorized, session untracked.' });
    }

    // Construct light-weight admin object from token claims to avoid DB call
    req.admin = {
      _id: decoded?.id,
      name: decoded?.name,
      email: decoded?.email,
      role: decoded?.role,
      isActive: true
    };
    req.sessionId = decoded?.sessionId;
    next();
  } catch (error) {
    console.error(`Auth middleware verification failed: ${error.message}`);
    return res.status(401).json({ message: 'Not authorized, session expired or invalid.' });
  }
};

export const protectOptional = async (req, res, next) => {
  let token;

  // 1. Check Authorization headers
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  // 2. Fallback to reading cookies if needed
  if (!token && req.headers.cookie) {
    const cookieToken = req.headers.cookie
      .split(';')
      .find(c => c.trim().startsWith('token='));
    if (cookieToken) {
      token = cookieToken.split('=')[1];
    }
  }

  // 3. Fallback to reading from query parameters (commonly for file exports/downloads)
  if (!token && req.query && req.query.token) {
    token = req.query.token;
  }

  if (token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      if (decoded && decoded.sessionId) {
        req.admin = {
          _id: decoded.id,
          name: decoded.name,
          email: decoded.email,
          role: decoded.role,
          isActive: true
        };
        req.sessionId = decoded.sessionId;
      }
    } catch (error) {
      console.warn(`Optional Auth middleware verification bypassed: ${error.message}`);
    }
  }
  next();
};

// Role-based authorization
export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.admin) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized, admin security credentials missing.'
      });
    }
    const role = req.admin?.role;
    if (!role || !roles.includes(role)) {
      return res.status(403).json({
        success: false,
        message: `Access denied. Requires one of the following roles: [${roles.join(', ')}]. Current role: [${role || 'NONE'}]`
      });
    }
    next();
  };
};

export const protectUser = async (req, res, next) => {
  let token;

  // 1. Check Authorization headers
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  // 2. Fallback to reading cookies if needed
  if (!token && req.headers.cookie) {
    const cookieToken = req.headers.cookie
      .split(';')
      .find(c => c.trim().startsWith('userToken=') || c.trim().startsWith('token='));
    if (cookieToken) {
      token = cookieToken.split('=')[1];
    }
  }

  const isReviewApi = req.originalUrl && (req.originalUrl.startsWith('/api/reviews') || req.originalUrl.includes('/reviews'));

  if (!token) {
    if (isReviewApi) {
      return res.status(401).json({
        success: false,
        message: "Please login to submit a review."
      });
    }
    return res.status(401).json({ message: 'Not authorized, security token missing.' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Retrieve the user from DB
    const user = await User.findById(decoded.id);
    if (!user) {
      if (isReviewApi) {
        return res.status(401).json({
          success: false,
          message: "Please login to submit a review."
        });
      }
      return res.status(401).json({ message: 'Not authorized, user account not found.' });
    }

    if (!user.isActive || user.isDeleted) {
      return res.status(403).json({ message: 'Not authorized, user account is inactive or deleted.' });
    }

    // Assign to req.user for down-stream middleware & controllers
    req.user = {
      _id: user._id,
      full_name: user.full_name,
      email: user.email,
      company_name: user.company_name
    };

    next();
  } catch (error) {
    console.error(`User Auth middleware verification failed: ${error.message}`);
    if (isReviewApi) {
      return res.status(401).json({
        success: false,
        message: "Please login to submit a review."
      });
    }
    return res.status(401).json({ message: 'Not authorized, token expired or invalid.' });
  }
};

export const protectUserOrAdmin = async (req, res, next) => {
  let token;

  // 1. Check Authorization headers
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  // 2. Fallback to cookies
  if (!token && req.headers.cookie) {
    const cookieToken = req.headers.cookie
      .split(';')
      .find(c => c.trim().startsWith('token=') || c.trim().startsWith('userToken='));
    if (cookieToken) {
      token = cookieToken.split('=')[1];
    }
  }

  if (!token) {
    return res.status(401).json({ message: 'Not authorized, token missing.' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Check if standard Admin or B2C User
    if (decoded.role === 'ADMIN' || decoded.role === 'SUPER_ADMIN') {
      req.admin = {
        _id: decoded.id,
        name: decoded.name,
        email: decoded.email,
        role: decoded.role,
        isActive: true
      };
      req.sessionId = decoded.sessionId;
      return next();
    } else {
      // User
      const user = await User.findById(decoded.id);
      if (!user) {
        return res.status(401).json({ message: 'Not authorized, user not found.' });
      }
      if (!user.isActive || user.isDeleted) {
        return res.status(403).json({ message: 'Not authorized, user account is inactive or deleted.' });
      }
      req.user = {
        _id: user._id,
        full_name: user.full_name,
        email: user.email,
        company_name: user.company_name
      };
      return next();
    }
  } catch (error) {
    console.error(`User/Admin Auth verification failed: ${error.message}`);
    return res.status(401).json({ message: 'Not authorized, token expired or invalid.' });
  }
};


