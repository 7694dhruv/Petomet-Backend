import express from 'express';
import {
  createPromoText,
  getPromoTexts,
  getActivePromoTexts,
  updatePromoText,
  deletePromoText
} from '../controllers/promoTextController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = express.Router();

// Public route to fetch active promo texts
router.get('/active', getActivePromoTexts);

router.route('/')
  .post(protect, authorize('ADMIN', 'SUPER_ADMIN'), createPromoText)
  .get(protect, authorize('ADMIN', 'SUPER_ADMIN'), getPromoTexts);

router.route('/:id')
  .put(protect, authorize('ADMIN', 'SUPER_ADMIN'), updatePromoText)
  .delete(protect, authorize('SUPER_ADMIN'), deletePromoText);

export default router;
