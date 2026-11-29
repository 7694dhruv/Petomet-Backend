import express from 'express';
import {
  login,
  verifyOtp,
  resendOtp,
  logout,
  forgotPassword,
  resetPassword,
  googleLogin,
  changePassword,
  register,
  refresh
} from '../controllers/authController.js';
import { protect } from '../middleware/auth.js';
import { authLimiter, otpLimiter } from '../middleware/rateLimiter.js';

const router = express.Router();

router.post('/login', authLimiter, login);
router.post('/verify-otp', otpLimiter, verifyOtp);
router.post('/resend-otp', otpLimiter, resendOtp);
router.post('/logout', protect, logout);
router.post('/refresh', otpLimiter, refresh);
router.post('/forgot-password', authLimiter, forgotPassword);
router.post('/reset-password', authLimiter, resetPassword);
router.post('/change-password', protect, changePassword);
router.post('/register', authLimiter, register);
router.post("/google", googleLogin);

export default router;
