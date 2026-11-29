import express from 'express';
import {
  createCampaign,
  getCampaigns,
  getActiveCampaign,
  updateCampaign,
  deleteCampaign
} from '../controllers/campaignController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = express.Router();

// Public route to fetch active campaign details
router.get('/active', getActiveCampaign);

router.route('/')
  .post(protect, authorize('ADMIN', 'SUPER_ADMIN'), createCampaign)
  .get(protect, authorize('ADMIN', 'SUPER_ADMIN'), getCampaigns);

router.route('/:id')
  .put(protect, authorize('ADMIN', 'SUPER_ADMIN'), updateCampaign)
  .delete(protect, authorize('SUPER_ADMIN'), deleteCampaign);

export default router;
