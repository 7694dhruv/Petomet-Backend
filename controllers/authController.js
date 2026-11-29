import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import Admin from '../models/Admin.js';
import User from '../models/User.js';
import AuditLog from '../models/AuditLog.js';
import Session from '../models/Session.js';
import { generateOTP } from '../utils/otpGenerator.js';
import { sendEmail } from '../utils/sendEmail.js';
import { OAuth2Client } from "google-auth-library";

// Password complexity helper (min 8 chars, 1 uppercase, 1 lowercase, 1 number)
const validatePassword = (password) => {
  const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;
  return passwordRegex.test(password);
};

// Helper to log audit actions
const logAudit = async (adminId, email, action, details, req) => {
  try {
    let adminName = 'Guest';
    if (adminId) {
      const admin = await Admin.findById(adminId);
      if (admin) adminName = admin.name;
    } else if (req && req.admin) {
      adminName = req.admin.name;
    }

    await AuditLog.create({
      adminId,
      adminEmail: email,
      adminName,
      action,
      details,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent']
    });
  } catch (error) {
    console.error('Audit logger failed:', error.message);
  }
};

// 1. Admin Login (Credentials entry -> Send OTP)
export const login = async (req, res, next) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required.' });
  }

  try {
    const admin = await Admin.findOne({ email: email.toLowerCase() });

    // Check account lockout
    if (admin && admin.lockUntil && admin.lockUntil > Date.now()) {
      const remainingMin = Math.ceil((admin.lockUntil - Date.now()) / (60 * 1000));
      return res.status(403).json({
        message: `Your account is temporarily locked due to multiple failed attempts. Try again in ${remainingMin} minutes.`
      });
    }

    if (!admin || !(await admin.comparePassword(password))) {
      if (admin) {
        admin.failedLoginAttempts += 1;
        if (admin.failedLoginAttempts >= 5) {
          admin.lockUntil = new Date(Date.now() + 15 * 60 * 1000); // Lock for 15 mins
          await logAudit(admin._id, admin.email, 'ACCOUNT_LOCKED', 'Account locked due to 5 failed login attempts.', req);
        }
        await admin.save();
      }
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    // Check if account is active
    if (!admin.isActive) {
      return res.status(403).json({ message: 'Account is deactivated. Please contact your Super Admin.' });
    }

    // Reset lockout counters on successful password verification
    admin.failedLoginAttempts = 0;
    admin.lockUntil = undefined;

    // Generate OTP
    const rawOtp = generateOTP();
    console.log(`[DEV_LOG] Generated OTP: ${rawOtp}`);
    const salt = await bcrypt.genSalt(10);
    admin.otp = await bcrypt.hash(rawOtp, salt);
    admin.otpExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes validity
    admin.otpAttempts = 0;
    await admin.save();

    // Send email with OTP
    await sendEmail({
      to: admin.email,
      subject: 'Your 6-Digit Admin Verification OTP Code',
      text: `Your OTP for Solyug Energy Admin Login is: ${rawOtp}. This OTP is valid for 10 minutes. Please do not share it with anyone.`,
      html: `
        <div style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #eee; border-radius: 10px; max-width: 500px;">
          <h2 style="color: #2563eb; margin-bottom: 20px;">Solyug Energy Admin Panel</h2>
          <p>Hello <strong>${admin.name}</strong>,</p>
          <p>Please use the following 6-digit verification code to complete your login request:</p>
          <div style="font-size: 28px; font-weight: bold; letter-spacing: 4px; color: #1e293b; padding: 15px 0; text-align: center; border-radius: 5px; background: #f8fafc; margin: 20px 0;">
            ${rawOtp}
          </div>
          <p style="font-size: 12px; color: #64748b;">This OTP code is valid for exactly <strong>10 minutes</strong>. If you did not make this request, please change your password immediately.</p>
        </div>
      `
    });

    await logAudit(admin._id, admin.email, 'LOGIN_ATTEMPT', 'Verified credentials. OTP code dispatched.', req);

    return res.status(200).json({
      message: 'Credentials valid. Verification OTP has been sent to your registered email.',
      email: admin.email
    });
  } catch (error) {
    next(error);
  }
};

// Token generation helper
const generateTokens = (admin, sessionId) => {
  const accessToken = jwt.sign(
    { id: admin._id, name: admin.name, email: admin.email, role: admin.role, sessionId },
    process.env.JWT_SECRET,
    { expiresIn: '30m' }
  );

  const refreshSecret = process.env.JWT_REFRESH_SECRET || (process.env.JWT_SECRET + '_refresh');
  const refreshToken = jwt.sign(
    { sessionId, id: admin._id, jti: crypto.randomBytes(16).toString('hex') },
    refreshSecret,
    { expiresIn: '7d' }
  );

  const refreshTokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');

  return { accessToken, refreshToken, refreshTokenHash };
};

const setRefreshTokenCookie = (res, refreshToken) => {
  res.cookie('refreshToken', refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    sameSite: 'strict'
  });
};

// 2. Verify OTP (OTP entry -> JWT Session issue)
export const verifyOtp = async (req, res, next) => {
  const { email, otp } = req.body;

  if (!email || !otp) {
    return res.status(400).json({ message: 'Email and OTP code are required.' });
  }

  try {
    const admin = await Admin.findOne({ email: email.toLowerCase() });

    if (!admin || !admin.otp) {
      return res.status(400).json({ message: 'No login request active. Please login with password first.' });
    }

    // Check if OTP is expired
    if (admin.otpExpires < Date.now()) {
      admin.otp = undefined;
      admin.otpExpires = undefined;
      admin.otpAttempts = 0;
      await admin.save();
      return res.status(400).json({ message: 'Verification OTP has expired. Please request a new one.' });
    }

    // Check OTP validation attempt limits
    if (admin.otpAttempts >= 3) {
      admin.otp = undefined;
      admin.otpExpires = undefined;
      admin.otpAttempts = 0;
      await admin.save();
      return res.status(400).json({ message: 'Maximum OTP verification attempts exceeded. Please login again.' });
    }

    // Verify OTP comparison
    const isMatch = await admin.compareOtp(otp);

    if (!isMatch) {
      admin.otpAttempts += 1;
      await admin.save();
      await logAudit(admin._id, admin.email, 'OTP_VERIFY_FAILED', `Failed OTP attempt (${admin.otpAttempts}/3)`, req);

      if (admin.otpAttempts >= 3) {
        admin.otp = undefined;
        admin.otpExpires = undefined;
        admin.otpAttempts = 0;
        await admin.save();
        return res.status(400).json({ message: 'Maximum OTP attempts reached. Your session was reset, please login again.' });
      }

      return res.status(400).json({ message: `Invalid OTP. You have ${3 - admin.otpAttempts} attempts remaining.` });
    }

    // Success - Clear OTP fields and establish session
    admin.otp = undefined;
    admin.otpExpires = undefined;
    admin.otpAttempts = 0;
    admin.lastLoginAt = new Date();
    await admin.save();

    // Create session in database
    const session = new Session({
      adminId: admin._id,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown',
      deviceInfo: req.headers['user-agent'] || 'unknown',
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days
    });

    // Generate tokens
    const { accessToken, refreshToken, refreshTokenHash } = generateTokens(admin, session._id);

    // Assign refresh token hash to session
    session.refreshTokenHash = refreshTokenHash;
    await session.save();

    // Set refresh token cookie
    setRefreshTokenCookie(res, refreshToken);

    // Clear legacy token cookie if any
    res.clearCookie('token');

    await logAudit(admin._id, admin.email, 'LOGIN_SUCCESS', 'Verification successful. Dashboard access granted.', req);

    return res.status(200).json({
      message: 'Login successful.',
      token: accessToken,
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        isActive: admin.isActive
      }
    });
  } catch (error) {
    next(error);
  }
};

// 3. Resend OTP
export const resendOtp = async (req, res, next) => {
  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ message: 'Email address is required.' });
  }

  try {
    const admin = await Admin.findOne({ email: email.toLowerCase() });

    if (!admin) {
      return res.status(404).json({ message: 'Account not found.' });
    }

    if (!admin.isActive) {
      return res.status(403).json({ message: 'Account is deactivated.' });
    }

    // Generate new OTP
    const rawOtp = generateOTP();
    console.log(`[DEV_LOG] Generated OTP: ${rawOtp}`);
    const salt = await bcrypt.genSalt(10);
    admin.otp = await bcrypt.hash(rawOtp, salt);
    admin.otpExpires = new Date(Date.now() + 10 * 60 * 1000);
    admin.otpAttempts = 0;
    await admin.save();

    await sendEmail({
      to: admin.email,
      subject: 'New Solyug Admin Login Verification Code',
      text: `Your new login OTP code is: ${rawOtp}. Valid for 10 minutes.`,
      html: `
        <div style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #eee; border-radius: 10px; max-width: 500px;">
          <h2 style="color: #2563eb; margin-bottom: 20px;">Solyug Energy Admin Panel</h2>
          <p>Hello <strong>${admin.name}</strong>,</p>
          <p>Here is your new login verification code code:</p>
          <div style="font-size: 28px; font-weight: bold; letter-spacing: 4px; color: #1e293b; padding: 15px 0; text-align: center; border-radius: 5px; background: #f8fafc; margin: 20px 0;">
            ${rawOtp}
          </div>
          <p style="font-size: 12px; color: #64748b;">This OTP code is valid for exactly <strong>10 minutes</strong>.</p>
        </div>
      `
    });

    await logAudit(admin._id, admin.email, 'OTP_SENT', 'New OTP resubmitted.', req);

    return res.status(200).json({ message: 'New OTP successfully sent to your email.' });
  } catch (error) {
    next(error);
  }
};

// 4. Admin Logout
export const logout = async (req, res, next) => {
  try {
    if (req.sessionId) {
      await Session.findByIdAndUpdate(req.sessionId, {
        isActive: false,
        loggedOutAt: new Date(),
        refreshTokenHash: null
      });
    }

    if (req.admin) {
      await logAudit(req.admin._id, req.admin.email, 'LOGOUT', 'Logged out session.', req);
    }
    // Clear cookies
    res.clearCookie('token');
    res.clearCookie('refreshToken');
    return res.status(200).json({ message: 'Session logged out successfully.' });
  } catch (error) {
    next(error);
  }
};

// 4b. Refresh Token Rotation (RTR)
export const refresh = async (req, res, next) => {
  try {
    let refreshToken;

    // Parse cookie manually
    if (req.headers.cookie) {
      const cookieVal = req.headers.cookie
        .split(';')
        .find(c => c.trim().startsWith('refreshToken='));
      if (cookieVal) {
        refreshToken = cookieVal.split('=')[1];
      }
    }

    if (!refreshToken) {
      return res.status(401).json({ message: 'Refresh token missing. Please log in again.' });
    }

    const refreshSecret = process.env.JWT_REFRESH_SECRET || (process.env.JWT_SECRET + '_refresh');

    let decoded;
    try {
      decoded = jwt.verify(refreshToken, refreshSecret);
    } catch (err) {
      return res.status(401).json({ message: 'Invalid or expired refresh token. Please log in again.' });
    }

    if (!decoded.sessionId) {
      return res.status(401).json({ message: 'Invalid token payload.' });
    }

    // Hash the incoming refresh token to compare with the one stored in DB
    const incomingHash = crypto.createHash('sha256').update(refreshToken).digest('hex');

    // Retrieve session
    const session = await Session.findOne({
      _id: decoded.sessionId,
      isActive: true,
      expiresAt: { $gt: new Date() }
    });

    if (!session) {
      return res.status(401).json({ message: 'Session expired or invalid. Please log in again.' });
    }

    // Verify token matches the stored hash
    if (session.refreshTokenHash !== incomingHash) {
      // Security warning: Token reuse detected! Revoke the entire session.
      session.isActive = false;
      session.refreshTokenHash = null;
      await session.save();

      res.clearCookie('refreshToken');
      res.clearCookie('token');

      await logAudit(
        session.adminId,
        'N/A',
        'TOKEN_REUSE_WARNING',
        'Potential refresh token reuse detected. Revoking session.',
        req
      );

      return res.status(401).json({ message: 'Potential security breach. Session revoked.' });
    }

    // Verify admin is still active and exists
    const admin = await Admin.findById(session.adminId);
    if (!admin) {
      return res.status(401).json({ message: 'Account no longer exists.' });
    }

    if (!admin.isActive) {
      return res.status(403).json({ message: 'Account is deactivated. Please contact your Super Admin.' });
    }

    // Generate new set of tokens (Rotation)
    const { accessToken, refreshToken: newRefreshToken, refreshTokenHash: newHash } = generateTokens(admin, session._id);

    // Update session and extend expiry (7 days)
    session.refreshTokenHash = newHash;
    session.expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await session.save();

    // Set new refresh token cookie
    setRefreshTokenCookie(res, newRefreshToken);

    // Clear old token cookie if any
    res.clearCookie('token');

    return res.status(200).json({
      token: accessToken,
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        isActive: admin.isActive
      }
    });
  } catch (error) {
    next(error);
  }
};

// 5. Forgot Password Token Request
export const forgotPassword = async (req, res, next) => {
  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ message: 'Email address is required.' });
  }

  try {
    const admin = await Admin.findOne({ email: email.toLowerCase() });

    // To prevent email harvesting, return success message even if admin doesn't exist
    if (!admin) {
      return res.status(200).json({
        message: 'If the email matches a registered account, instructions to reset your password have been sent.'
      });
    }

    if (!admin.isActive) {
      return res.status(403).json({ message: 'Account is deactivated.' });
    }

    // Generate a simple hex reset token
    const resetToken = crypto.randomBytes(20).toString('hex');
    admin.resetPasswordToken = resetToken;
    admin.resetPasswordExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour validity
    await admin.save();

    await sendEmail({
      to: admin.email,
      subject: 'Solyug Admin Password Reset Request',
      text: `You are receiving this because you requested a password reset. Please use the following token to reset your password: ${resetToken}`,
      html: `
        <div style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #eee; border-radius: 10px; max-width: 500px;">
          <h2 style="color: #2563eb; margin-bottom: 20px;">Solyug Energy Reset Password</h2>
          <p>Hello,</p>
          <p>You requested a password reset. Please copy and paste the following token into the reset form:</p>
          <div style="font-size: 16px; font-weight: bold; color: #2563eb; padding: 15px; text-align: center; border-radius: 5px; background: #f8fafc; border: 1px dashed #2563eb; margin: 20px 0;">
            ${resetToken}
          </div>
          <p style="font-size: 12px; color: #64748b;">This reset token expires in exactly <strong>1 hour</strong>. If you did not make this request, you can safely ignore this email.</p>
        </div>
      `
    });

    await logAudit(admin._id, admin.email, 'PASSWORD_RESET_REQUESTED', 'Password reset instructions dispatched.', req);

    return res.status(200).json({
      message: 'If the email matches a registered account, instructions to reset your password have been sent.'
    });
  } catch (error) {
    next(error);
  }
};

// 6. Reset Password Form Execution
export const resetPassword = async (req, res, next) => {
  const { token, password } = req.body;

  if (!token || !password) {
    return res.status(400).json({ message: 'Token and new password are required.' });
  }

  if (!validatePassword(password)) {
    return res.status(400).json({
      message: 'Password must be at least 8 characters long, and contain at least one uppercase letter, one lowercase letter, and one number.'
    });
  }

  try {
    const admin = await Admin.findOne({
      resetPasswordToken: token,
      resetPasswordExpires: { $gt: Date.now() }
    });

    if (!admin) {
      return res.status(400).json({ message: 'Invalid or expired password reset token.' });
    }

    // Save new password (pre-save hook hashes it automatically)
    admin.password = password;
    admin.resetPasswordToken = undefined;
    admin.resetPasswordExpires = undefined;
    await admin.save();

    await logAudit(admin._id, admin.email, 'PASSWORD_RESET_SUCCESS', 'Password reset successfully executed.', req);

    return res.status(200).json({ message: 'Password has been reset successfully. You may now login.' });
  } catch (error) {
    next(error);
  }
};

// 7. Change Password (Inside settings, authenticated)
export const changePassword = async (req, res, next) => {
  const { currentPassword, newPassword } = req.body;

  if (!currentPassword || !newPassword) {
    return res.status(400).json({ message: 'Current and new password are required.' });
  }

  if (!validatePassword(newPassword)) {
    return res.status(400).json({
      message: 'New password must be at least 8 characters long, and contain at least one uppercase letter, one lowercase letter, and one number.'
    });
  }

  try {
    const admin = await Admin.findById(req.admin._id);

    if (!(await admin.comparePassword(currentPassword))) {
      return res.status(400).json({ message: 'Incorrect current password.' });
    }

    admin.password = newPassword;
    await admin.save();

    await logAudit(admin._id, admin.email, 'PASSWORD_CHANGED', 'Password changed by administrator.', req);

    return res.status(200).json({ message: 'Password has been updated successfully.' });
  } catch (error) {
    next(error);
  }
};

// 8. Public Admin Registration (Sign Up)
export const register = async (req, res, next) => {
  const { name, email, password, confirmPassword, role, status } = req.body;

  if (!name || !email || !password || !confirmPassword) {
    return res.status(400).json({ message: 'Name, email, password, and confirm password are required.' });
  }

  if (password !== confirmPassword) {
    return res.status(400).json({ message: 'Passwords do not match.' });
  }

  if (!validatePassword(password)) {
    return res.status(400).json({
      message: 'Password must be at least 8 characters long, and contain at least one uppercase letter, one lowercase letter, and one number.'
    });
  }

  try {
    // Check if email already exists globally amongst admins or users
    const existingAdmin = await Admin.findOne({ email: email.toLowerCase() });
    if (existingAdmin) {
      return res.status(400).json({ message: 'An admin account with this email already exists.' });
    }
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res.status(400).json({ message: 'A user account with this email already exists.' });
    }

    const isActive = status === 'Inactive' ? false : true;

    const admin = await Admin.create({
      name,
      email: email.toLowerCase(),
      password,
      role: role || 'ADMIN',
      isActive
    });

    await logAudit(admin._id, admin.email, 'ADMIN_REGISTERED', `Self-registered admin account: ${admin.email} (Role: ${admin.role})`, req);

    const created = await Admin.findById(admin._id).select('-password');
    return res.status(201).json({
      message: 'Admin account successfully registered. You may now log in.',
      admin: created
    });
  } catch (error) {
    next(error);
  }
};

const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

export const googleLogin = async (req, res, next) => {
  try {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({
        message: "Google token is required",
      });
    }

    const ticket = await client.verifyIdToken({
      idToken: token,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();

     console.log("=========== GOOGLE PAYLOAD ===========");
    console.log(payload);
    console.log("======================================");


    return res.status(200).json({
      success: true,
      payload,
    });

  } catch (error) {
    next(error);
  }
};
