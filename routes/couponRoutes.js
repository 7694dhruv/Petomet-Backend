import express from 'express';
import {
  createCoupon,
  getCoupons,
  getDeletedCoupons,
  updateCoupon,
  deleteCoupon,
  restoreCoupon,
  permanentlyDeleteCoupon,
  validateCoupon
} from '../controllers/couponController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = express.Router();

// Public route to validate coupon (used by user shopping cart/checkout)
router.post('/validate', validateCoupon);

// Admin-only management endpoints
router.route('/deleted')
  .get(protect, authorize('ADMIN', 'SUPER_ADMIN'), getDeletedCoupons);

router.route('/:id/restore')
  .put(protect, authorize('ADMIN', 'SUPER_ADMIN'), restoreCoupon);

router.route('/:id/permanent')
  .delete(protect, authorize('SUPER_ADMIN'), permanentlyDeleteCoupon);

router.route('/')
  .post(protect, authorize('ADMIN', 'SUPER_ADMIN'), createCoupon)
  .get(protect, authorize('ADMIN', 'SUPER_ADMIN'), getCoupons);

router.route('/:id')
  .put(protect, authorize('ADMIN', 'SUPER_ADMIN'), updateCoupon)
  .delete(protect, authorize('ADMIN', 'SUPER_ADMIN'), deleteCoupon);

export default router;
