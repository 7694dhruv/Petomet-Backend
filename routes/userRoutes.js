import express from 'express';
import {
  createUser,
  getUsers,
  getUserById,
  updateUser,
  toggleUserStatus,
  resetUserPassword,
  verifyUserEmail,
  verifyUserMobile,
  softDeleteUser,
  restoreUser,
  permanentDeleteUser,
  getDeletedUsers,
  loginUser,
  googleLoginUser,
  registerUser,
  verifyOtpUser,
  resendOtpUser,
  getUserProfile,
  logoutUser,
  // forgotPasswordUser,
  // verifyResetOtpUser,
  // resetPasswordUser,
  submitContactForm
} from '../controllers/userController.js';
import { protect, authorize, protectUser, protectUserOrAdmin } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';


const router = express.Router();

// 0. Public Auth Routes
router.post('/login', loginUser);
router.post('/google', googleLoginUser);
router.post('/register', registerUser);
router.post('/verify-otp', verifyOtpUser);
router.post('/resend-otp', resendOtpUser);
router.post('/logout', protectUser, logoutUser);
router.get('/profile', protectUser, getUserProfile);

// Password Reset Flow (Public)
// router.post('/forgot-password', forgotPasswordUser);
// router.post('/verify-reset-otp', verifyResetOtpUser);
// router.post('/reset-password', resetPasswordUser);

// Contact Form Submission (Public)
router.post('/contact', submitContactForm);

// B2C User / Admin update route
router.put('/:id', protectUserOrAdmin, upload.single('company_logo'), updateUser);

// All admin user routes are protected
router.use(protect);

// 1. Core CRUD
router.route('/')
  .post(authorize('SUPER_ADMIN'), upload.single('company_logo'), createUser)
  .get(authorize('ADMIN', 'SUPER_ADMIN'), getUsers);

// 2. Deleted user listings (MUST be defined before /:id)
router.get('/deleted', authorize('SUPER_ADMIN'), getDeletedUsers);

router.route('/:id')
  .get(authorize('ADMIN', 'SUPER_ADMIN'), getUserById)
  .delete(authorize('SUPER_ADMIN'), softDeleteUser);

// 3. Status Toggling (ADMIN and SUPER_ADMIN)
router.patch('/:id/toggle-status', authorize('ADMIN', 'SUPER_ADMIN'), toggleUserStatus);

// 4. Operations (SUPER_ADMIN only)
router.patch('/:id/reset-password', authorize('SUPER_ADMIN'), resetUserPassword);
router.patch('/:id/verify-email', authorize('SUPER_ADMIN'), verifyUserEmail);
router.patch('/:id/verify-mobile', authorize('SUPER_ADMIN'), verifyUserMobile);
router.patch('/:id/restore', authorize('SUPER_ADMIN'), restoreUser);
router.delete('/:id/permanent', authorize('SUPER_ADMIN'), permanentDeleteUser);

export default router;
