import express from 'express';
import {
  createBrand,
  getBrands,
  getBrandById,
  updateBrand,
  deleteBrand
} from '../controllers/brandController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = express.Router();

router.route('/')
  .post(protect, authorize('ADMIN', 'SUPER_ADMIN'), createBrand)
  .get(getBrands);

router.route('/:id')
  .get(getBrandById)
  .put(protect, authorize('ADMIN', 'SUPER_ADMIN'), updateBrand)
  .delete(protect, authorize('SUPER_ADMIN'), deleteBrand);

export default router;
