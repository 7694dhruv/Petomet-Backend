import express from 'express';
import {
  trackActivity,
  getActivityLogs,
  getUserActivityHistory,
  getMostSearchedKeywords,
  getMostViewedProducts,
  getTopCartProducts,
  getTopWishlistProducts,
  getLoginAnalytics,
  getDashboardAnalytics,
  exportActivityLogs,
  getActiveCarts
} from '../controllers/userActivityController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = express.Router();

// 1. Open tracking endpoint (accessible from public B2B client apps)
router.post('/track', trackActivity);

// 2. Protected admin queries
router.use(protect);

router.get('/', authorize('ADMIN', 'SUPER_ADMIN'), getActivityLogs);
router.get('/dashboard-analytics', authorize('ADMIN', 'SUPER_ADMIN'), getDashboardAnalytics);
router.get('/most-searched-keywords', authorize('ADMIN', 'SUPER_ADMIN'), getMostSearchedKeywords);
router.get('/most-viewed-products', authorize('ADMIN', 'SUPER_ADMIN'), getMostViewedProducts);
router.get('/top-cart-products', authorize('ADMIN', 'SUPER_ADMIN'), getTopCartProducts);
router.get('/top-wishlist-products', authorize('ADMIN', 'SUPER_ADMIN'), getTopWishlistProducts);
router.get('/login-analytics', authorize('ADMIN', 'SUPER_ADMIN'), getLoginAnalytics);
router.get('/user/:userId', authorize('ADMIN', 'SUPER_ADMIN'), getUserActivityHistory);
router.get('/active-carts', authorize('ADMIN', 'SUPER_ADMIN'), getActiveCarts);


// 3. Super Admin only export reports
router.get('/export', authorize('SUPER_ADMIN'), exportActivityLogs);

export default router;
