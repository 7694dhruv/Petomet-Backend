import express from 'express';
import {
  createOrder,
  getMyOrders,
  getOrderById,
  cancelOrder,
  getOrders,
  updateOrderStatus
} from '../controllers/orderController.js';
import { protect, protectUser, protectUserOrAdmin, authorize } from '../middleware/auth.js';

const router = express.Router();

// User-focused and Shared endpoints
router.route('/')
  .post(protectUser, createOrder)
  .get(protectUser, getMyOrders);

// User history alias requested in spec
router.route('/users/orders')
  .get(protectUser, getMyOrders);

router.route('/:id')
  .get(protectUserOrAdmin, getOrderById)
  .put(protectUserOrAdmin, cancelOrder);

// Admin-specific endpoints
router.route('/admin/all')
  .get(protect, authorize('ADMIN', 'SUPER_ADMIN'), getOrders);

router.route('/admin/:id')
  .get(protect, authorize('ADMIN', 'SUPER_ADMIN'), getOrderById)
  .put(protect, authorize('ADMIN', 'SUPER_ADMIN'), updateOrderStatus);

// Patch status endpoint requested in spec
router.route('/:id/status')
  .patch(protect, authorize('ADMIN', 'SUPER_ADMIN'), updateOrderStatus);

export default router;
