import Admin from '../models/Admin.js';
import AuditLog from '../models/AuditLog.js';

// Password complexity helper (min 8 chars, 1 uppercase, 1 lowercase, 1 number)
const validatePassword = (password) => {
  const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;
  return passwordRegex.test(password);
};

// Create Admin
export const createAdmin = async (req, res, next) => {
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

  // Enforce role assignment rules
  if (role === 'SUPER_ADMIN' && req.admin.role !== 'SUPER_ADMIN') {
    return res.status(403).json({ message: 'Only Super Admin users can assign the Super Admin role.' });
  }

  try {
    // Check if email already exists amongst active admins
    const existingAdmin = await Admin.findOne({ email: email.toLowerCase(), isDeleted: { $ne: true } });
    if (existingAdmin) {
      return res.status(400).json({ message: 'An active admin account with this email already exists.' });
    }

    const isActive = status === 'Active' || status === true;

    const admin = await Admin.create({
      name,
      email: email.toLowerCase(),
      password,
      role: role || 'ADMIN',
      isActive,
      createdBy: req.admin._id
    });

    await AuditLog.create({
      adminId: req.admin._id,
      adminEmail: req.admin.email,
      adminName: req.admin.name,
      action: 'ADMIN_CREATED',
      details: `Created admin: ${admin.email} (Role: ${admin.role}, Active: ${admin.isActive})`,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent']
    });

    const created = await Admin.findById(admin._id).select('-password');
    return res.status(201).json(created);
  } catch (error) {
    next(error);
  }
};

// Get All Admins with search and filters (excluding soft-deleted)
export const getAdmins = async (req, res, next) => {
  const { search, role, isActive } = req.query;

  try {
    // Enforce excluding soft-deleted admins
    let query = { isDeleted: { $ne: true } };

    // Search filter
    if (search && search.trim()) {
      query.$or = [
        { name: { $regex: search.trim(), $options: 'i' } },
        { email: { $regex: search.trim(), $options: 'i' } }
      ];
    }

    // Role filter
    if (role && role !== 'All') {
      query.role = role;
    }

    // Status filter
    if (isActive && isActive !== 'All') {
      query.isActive = isActive === 'true';
    }

    const admins = await Admin.find(query)
      .populate('createdBy', 'name email')
      .select('-password -otp -otpExpires -otpAttempts')
      .sort({ createdAt: -1 });

    return res.status(200).json(admins);
  } catch (error) {
    next(error);
  }
};

// Edit Admin details
export const updateAdmin = async (req, res, next) => {
  const { id } = req.params;
  const { name, role, isActive } = req.body;

  try {
    const admin = await Admin.findOne({ _id: id, isDeleted: { $ne: true } });
    if (!admin) {
      return res.status(404).json({ message: 'Admin account not found.' });
    }

    // Enforce role assignment checks on update
    if (role !== undefined && role === 'SUPER_ADMIN' && admin.role !== 'SUPER_ADMIN' && req.admin.role !== 'SUPER_ADMIN') {
      return res.status(403).json({ message: 'Only Super Admin users can promote to Super Admin role.' });
    }

    // Safeguard: Prevent self-deactivation or self-role changes
    if (id === req.admin._id.toString()) {
      if (isActive !== undefined && !isActive) {
        return res.status(400).json({ message: 'You cannot deactivate your own active session account.' });
      }
      if (role !== undefined && role !== admin.role) {
        return res.status(400).json({ message: 'You cannot change your own admin privilege role.' });
      }
    }

    if (name !== undefined) admin.name = name;
    if (role !== undefined) admin.role = role;
    if (isActive !== undefined) admin.isActive = isActive;

    await admin.save();

    await AuditLog.create({
      adminId: req.admin._id,
      adminEmail: req.admin.email,
      adminName: req.admin.name,
      action: 'ADMIN_UPDATED',
      details: `Modified admin: ${admin.email} (Role: ${admin.role}, Active: ${admin.isActive})`,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent']
    });

    const updated = await Admin.findById(admin._id).select('-password');
    return res.status(200).json(updated);
  } catch (error) {
    next(error);
  }
};

// Delete Admin account (Soft Delete)
export const deleteAdmin = async (req, res, next) => {
  const { id } = req.params;

  try {
    const admin = await Admin.findOne({ _id: id, isDeleted: { $ne: true } });
    if (!admin) {
      return res.status(404).json({ message: 'Admin account not found.' });
    }

    // Safeguard: Prevent self-deletion
    if (id === req.admin._id.toString()) {
      return res.status(400).json({ message: 'You cannot delete your own active session account.' });
    }

    // Perform Soft Delete
    admin.isDeleted = true;
    admin.isActive = false;
    await admin.save();

    await AuditLog.create({
      adminId: req.admin._id,
      adminEmail: req.admin.email,
      adminName: req.admin.name,
      action: 'ADMIN_DELETED',
      details: `Soft deleted admin account: ${admin.email}`,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent']
    });

    return res.status(200).json({ message: 'Admin account successfully soft deleted.' });
  } catch (error) {
    next(error);
  }
};

// Reset Password of another Admin
export const resetAdminPassword = async (req, res, next) => {
  const { id } = req.params;
  const { password } = req.body;

  if (!password) {
    return res.status(400).json({ message: 'New password is required.' });
  }

  if (!validatePassword(password)) {
    return res.status(400).json({
      message: 'Password must be at least 8 characters long, and contain at least one uppercase letter, one lowercase letter, and one number.'
    });
  }

  try {
    const admin = await Admin.findOne({ _id: id, isDeleted: { $ne: true } });
    if (!admin) {
      return res.status(404).json({ message: 'Admin account not found.' });
    }

    // Save new password (pre-save hook hashes it automatically)
    admin.password = password;
    await admin.save();

    await AuditLog.create({
      adminId: req.admin._id,
      adminEmail: req.admin.email,
      adminName: req.admin.name,
      action: 'ADMIN_PASSWORD_RESET',
      details: `Reset password override for admin: ${admin.email}`,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent']
    });

    return res.status(200).json({ message: 'Admin password reset override successfully completed.' });
  } catch (error) {
    next(error);
  }
};
