import express from 'express';
import {
  createCategory,
  getCategories,
  getCategoryById,
  updateCategory,
  deleteCategory,
  restoreCategory,
  permanentDeleteCategory
} from '../controllers/categoryController.js';
import { protect, authorize, protectOptional } from '../middleware/auth.js';
import { categoryUpload } from '../middleware/upload.js';

const router = express.Router();

router.route('/')
  .post(protect, authorize('SUPER_ADMIN'), categoryUpload, createCategory)
  .get(protectOptional, getCategories);

router.route('/:id')
  .get(getCategoryById)
  .put(protect, authorize('SUPER_ADMIN'), categoryUpload, updateCategory)
  .delete(protect, authorize('SUPER_ADMIN'), deleteCategory);

router.route('/:id/restore')
  .patch(protect, authorize('SUPER_ADMIN'), restoreCategory);

router.route('/:id/permanent')
  .delete(protect, authorize('SUPER_ADMIN'), permanentDeleteCategory);

export default router;
