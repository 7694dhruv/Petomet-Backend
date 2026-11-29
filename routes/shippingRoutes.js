import express from 'express';
import { getShippingSettings, updateShippingSettings } from '../controllers/shippingController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

router.get('/settings', getShippingSettings);
router.put('/settings', protect, updateShippingSettings);

export default router;
