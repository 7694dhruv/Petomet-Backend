import express from 'express';
import {
  createReview,
  getProductReviews,
  updateReview,
  deleteReview,
  adminDeleteReview,
  getReviewAnalytics
} from '../controllers/reviewController.js';
import { protect, protectUser, authorize } from '../middleware/auth.js';

const router = express.Router();

// Public route to view reviews for a product
router.get('/product/:productId', getProductReviews);

// Authenticated user actions
router.route('/')
  .post(protectUser, createReview);

router.route('/:id')
  .put(protectUser, updateReview)
  .delete(protectUser, deleteReview);

// Admin-only actions
router.delete('/admin/:id', protect, authorize('ADMIN', 'SUPER_ADMIN'), adminDeleteReview);
router.get('/analytics/dashboard', protect, authorize('ADMIN', 'SUPER_ADMIN'), getReviewAnalytics);

export default router;
