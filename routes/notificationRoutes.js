import express from 'express';
import {
  createNotification,
  getMyNotifications,
  markAsRead,
  deleteNotification
} from '../controllers/notificationController.js';
import { protect, protectUser } from '../middleware/auth.js';

const router = express.Router();

// Route to fetch notifications (handles both user or admin authorization)
const checkAuth = async (req, res, next) => {
  // Try admin auth first, then user auth
  try {
    await protect(req, res, () => {
      next();
    });
  } catch (err) {
    try {
      await protectUser(req, res, () => {
        next();
      });
    } catch (userErr) {
      return res.status(401).json({ message: 'Authentication required.' });
    }
  }
};

router.route('/')
  .post(protect, createNotification) // Admin can trigger a notification dispatch
  .get(checkAuth, getMyNotifications);

router.route('/:id')
  .patch(checkAuth, markAsRead)
  .delete(checkAuth, deleteNotification);

export default router;
