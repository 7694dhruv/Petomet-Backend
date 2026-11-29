import Admin from '../models/Admin.js';
import AuditLog from '../models/AuditLog.js';

// Get Current Admin Profile
export const getProfile = async (req, res, next) => {
  try {
    const admin = await Admin.findById(req.admin._id).select('-password -otp -otpExpires -otpAttempts');
    return res.status(200).json(admin);
  } catch (error) {
    next(error);
  }
};

// Update own profile (name only by design for safety)
export const updateProfile = async (req, res, next) => {
  const { name } = req.body;

  if (!name || !name.trim()) {
    return res.status(400).json({ message: 'Name is required to update profile.' });
  }

  try {
    const admin = await Admin.findById(req.admin._id);
    admin.name = name.trim();
    await admin.save();

    await AuditLog.create({
      adminId: admin._id,
      adminEmail: admin.email,
      action: 'PROFILE_UPDATED',
      details: `Name updated to: ${name.trim()}`,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent']
    });

    const updatedAdmin = await Admin.findById(admin._id).select('-password -otp -otpExpires -otpAttempts');
    return res.status(200).json(updatedAdmin);
  } catch (error) {
    next(error);
  }
};
