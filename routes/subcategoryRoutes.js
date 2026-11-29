import express from 'express';
import {
  createSubcategory,
  getSubcategories,
  getSubcategoryById,
  updateSubcategory,
  deleteSubcategory,
  restoreSubcategory,
  permanentDeleteSubcategory
} from '../controllers/subcategoryController.js';
import { protect, authorize, protectOptional } from '../middleware/auth.js';

const router = express.Router();

router.route('/')
  .post(protect, authorize('SUPER_ADMIN'), createSubcategory)
  .get(protectOptional, getSubcategories);

router.route('/:id')
  .get(getSubcategoryById)
  .put(protect, authorize('SUPER_ADMIN'), updateSubcategory)
  .delete(protect, authorize('SUPER_ADMIN'), deleteSubcategory);

router.route('/:id/restore')
  .patch(protect, authorize('SUPER_ADMIN'), restoreSubcategory);

router.route('/:id/permanent')
  .delete(protect, authorize('SUPER_ADMIN'), permanentDeleteSubcategory);

export default router;
