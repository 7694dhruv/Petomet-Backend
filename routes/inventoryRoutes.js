import express from 'express';
import {
  getInventory,
  getProductInventoryDetails,
  stockIn,
  stockOut,
  adjustStock,
  getInventoryHistory,
  exportInventoryReports,
  simulateOrder
} from '../controllers/inventoryController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = express.Router();

router.route('/')
  .get(protect, authorize('ADMIN', 'SUPER_ADMIN'), getInventory);

router.route('/history')
  .get(protect, authorize('ADMIN', 'SUPER_ADMIN'), getInventoryHistory);

router.route('/reports/export')
  .get(protect, authorize('SUPER_ADMIN'), exportInventoryReports);

router.route('/stock-in')
  .post(protect, authorize('SUPER_ADMIN'), stockIn);

router.route('/stock-out')
  .post(protect, authorize('SUPER_ADMIN'), stockOut);

router.route('/adjust-stock')
  .post(protect, authorize('ADMIN', 'SUPER_ADMIN'), adjustStock);

router.route('/simulate-order')
  .post(protect, simulateOrder);

router.route('/:productId')
  .get(protect, authorize('ADMIN', 'SUPER_ADMIN'), getProductInventoryDetails);

export default router;
