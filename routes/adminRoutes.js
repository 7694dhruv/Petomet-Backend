import express from 'express';
import {
  createAdmin,
  getAdmins,
  updateAdmin,
  deleteAdmin,
  resetAdminPassword
} from '../controllers/adminController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = express.Router();

// Protect all routes and restrict to SUPER_ADMIN only
router.use(protect, authorize('SUPER_ADMIN'));

router.route('/')
  .post(createAdmin)
  .get(getAdmins);

router.route('/:id')
  .put(updateAdmin)
  .delete(deleteAdmin);

router.post('/:id/reset-password', resetAdminPassword);

export default router;
