import express from 'express';
import {
  getDashboardSummary,
  getRevenueAnalytics,
  getOrdersAnalytics,
  getCustomerAnalytics,
  getProductAnalytics,
  getInventoryAnalytics,
  getBulkOrderAnalytics,
  getChartAnalytics
} from '../controllers/dashboardController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = express.Router();

// Require admin authentication and role verification for all dashboard routes
router.use(protect);
router.use(authorize('SUPER_ADMIN', 'ADMIN', 'MANAGER', 'SALES', 'INVENTORY'));

router.get('/', getDashboardSummary);
router.get('/revenue', getRevenueAnalytics);
router.get('/orders', getOrdersAnalytics);
router.get('/customers', getCustomerAnalytics);
router.get('/products', getProductAnalytics);
router.get('/inventory', getInventoryAnalytics);
router.get('/charts', getChartAnalytics);
router.get('/bulk-orders', getBulkOrderAnalytics);

export default router;
