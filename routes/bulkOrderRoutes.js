import express from 'express';
import {
  createBulkOrder,
  getBulkOrders,
  getBulkOrderById,
  updateBulkOrderStatus,
  assignBulkOrderAdmin,
  addBulkOrderNote,
  deleteBulkOrder,
  getBulkOrderStats
} from '../controllers/bulkOrderController.js';
import { protect, authorize } from '../middleware/auth.js';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';

// Custom inline middleware for optional B2C user authentication
const optionalUserAuth = async (req, res, next) => {
  let token;
  
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.headers.cookie) {
    const cookieToken = req.headers.cookie
      .split(';')
      .find(c => c.trim().startsWith('userToken=') || c.trim().startsWith('token='));
    if (cookieToken) {
      token = cookieToken.split('=')[1];
    }
  }

  if (token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id);
      if (user && user.isActive && !user.isDeleted) {
        req.user = {
          _id: user._id,
          full_name: user.full_name,
          email: user.email,
          company_name: user.company_name
        };
      }
    } catch (err) {
      console.warn('Optional B2C user token verification failed:', err.message);
    }
  }
  next();
};

const router = express.Router();

// B2C Customer submit route (optional auth to support guest inquiries)
router.post('/', optionalUserAuth, createBulkOrder);

// Admin-protected routes
router.get('/stats', protect, authorize('ADMIN', 'SUPER_ADMIN'), getBulkOrderStats);
router.get('/', protect, authorize('ADMIN', 'SUPER_ADMIN'), getBulkOrders);
router.get('/:id', protect, authorize('ADMIN', 'SUPER_ADMIN'), getBulkOrderById);
router.put('/:id/status', protect, authorize('ADMIN', 'SUPER_ADMIN'), updateBulkOrderStatus);
router.put('/:id/assign', protect, authorize('ADMIN', 'SUPER_ADMIN'), assignBulkOrderAdmin);
router.post('/:id/notes', protect, authorize('ADMIN', 'SUPER_ADMIN'), addBulkOrderNote);
router.delete('/:id', protect, authorize('ADMIN', 'SUPER_ADMIN'), deleteBulkOrder);

export default router;
