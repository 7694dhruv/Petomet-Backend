import express from 'express';
import { getSiteSettings, updateSiteSettings } from '../controllers/settingController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = express.Router();

router.get('/', protect, getSiteSettings);
router.put('/', protect, authorize('ADMIN', 'SUPER_ADMIN'), updateSiteSettings);

export default router;
