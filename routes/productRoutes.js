import express from 'express';
import {
  createProduct,
  getProducts,
  getProductById,
  updateProduct,
  deleteProduct,
  restoreProduct,
  permanentDeleteProduct,
  getRelatedProducts,
  getRecentlyViewedProducts
} from '../controllers/productController.js';
import { downloadTemplate, importProducts } from '../controllers/csvController.js';
import { protect, authorize, protectUser } from '../middleware/auth.js';
import { blogUpload, uploadCSV } from '../middleware/upload.js'; // Reused cover/gallery field uploader

const router = express.Router();

// Public / User endpoints
router.get('/recently-viewed', protectUser, getRecentlyViewedProducts);
router.get('/related/:id', getRelatedProducts);

router.get('/import/template', protect, authorize('ADMIN', 'SUPER_ADMIN'), downloadTemplate);
router.post('/import', protect, authorize('ADMIN', 'SUPER_ADMIN'), uploadCSV.single('file'), importProducts);

router.route('/')
  .post(protect, authorize('SUPER_ADMIN'), blogUpload, createProduct)
  .get(getProducts);

router.route('/:id')
  .get(getProductById)
  .put(protect, authorize('ADMIN', 'SUPER_ADMIN'), blogUpload, updateProduct)
  .delete(protect, authorize('SUPER_ADMIN'), deleteProduct);

router.patch('/:id/restore', protect, authorize('SUPER_ADMIN'), restoreProduct);
router.delete('/:id/permanent', protect, authorize('SUPER_ADMIN'), permanentDeleteProduct);


export default router;
