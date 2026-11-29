import express from 'express';
import {
  createPopup,
  getPopups,
  getPopupById,
  updatePopup,
  deletePopup,
  updatePopupStatus,
  getActivePopup,
  trackView,
  trackClick,
  trackClose
} from '../controllers/popupController.js';
import { protect, authorize } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';

const router = express.Router();

// Configure multer upload fields for popup images
const popupUpload = upload.fields([
  { name: 'desktopImage', maxCount: 1 },
  { name: 'mobileImage', maxCount: 1 }
]);

// Public Routes (User Frontend)
router.get('/active', getActivePopup);
router.post('/:id/view', trackView);
router.post('/:id/click', trackClick);
router.post('/:id/close', trackClose);

// Admin Routes
router.use(protect); // Ensure admin is logged in
router.use(authorize('SUPER_ADMIN', 'ADMIN')); // Ensure correct role

router.route('/')
  .post(popupUpload, createPopup)
  .get(getPopups);

router.route('/:id')
  .get(getPopupById)
  .put(popupUpload, updatePopup)
  .delete(deletePopup);

router.patch('/:id/status', updatePopupStatus);

export default router;
