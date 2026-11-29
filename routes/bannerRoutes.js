import express from 'express';
import {
  createBanner,
  getBanners,
  getBannerById,
  updateBanner,
  deleteBanner,
  restoreBanner,
  patchBannerStatus,
  reorderBanners,
  getBannersByLocation
} from '../controllers/bannerController.js';
import { protect, authorize } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';
import { generateResponsiveImages } from '../middleware/imageResizer.js';

const router = express.Router();

const bannerUpload = upload.fields([
  { name: 'desktopImage', maxCount: 1 },
  { name: 'tabletImage', maxCount: 1 },
  { name: 'mobileImage', maxCount: 1 }
]);

// Public route to fetch banners by location
router.get('/location/:location', getBannersByLocation);

// Reordering route - placed before ID routes to prevent overlap
router.patch('/reorder', protect, authorize('SUPER_ADMIN'), reorderBanners);

router.route('/')
  .post(protect, authorize('ADMIN', 'SUPER_ADMIN'), bannerUpload, generateResponsiveImages, createBanner)
  .get(protect, authorize('ADMIN', 'SUPER_ADMIN'), getBanners);

router.route('/:id')
  .get(protect, authorize('ADMIN', 'SUPER_ADMIN'), getBannerById)
  .put(protect, authorize('ADMIN', 'SUPER_ADMIN'), bannerUpload, generateResponsiveImages, updateBanner)
  .delete(protect, authorize('SUPER_ADMIN'), deleteBanner);

// Status and restore updates
router.patch('/:id/status', protect, authorize('ADMIN', 'SUPER_ADMIN'), patchBannerStatus);
router.patch('/:id/restore', protect, authorize('SUPER_ADMIN'), restoreBanner);

export default router;
