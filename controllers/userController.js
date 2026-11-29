import User from '../models/User.js';
import Admin from '../models/Admin.js';
import AuditLog from '../models/AuditLog.js';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { generateOTP } from '../utils/otpGenerator.js';
import { sendEmail } from '../utils/sendEmail.js';
import UserActivity from '../models/UserActivity.js';
import { parseUAString } from './userActivityController.js';
import dns from 'dns';
import net from 'net';
import { OAuth2Client } from 'google-auth-library';
import Address from '../models/Address.js';
import SiteSettings from '../models/SiteSettings.js';

// Helper to check if an email mailbox actually exists on the remote mail server
const verifyMailbox = async (email) => {
  const domain = email.toLowerCase().split('@')[1];
  if (!domain) return false;

  // Bypass checks for local/common test domains during development
  if (process.env.NODE_ENV !== 'production' && (domain.endsWith('.local') || domain === 'test.com' || domain === 'example.com' || domain === 'localhost')) {
    return true;
  }

  try {
    // 1. Resolve MX records
    const mxRecords = await dns.promises.resolveMx(domain);
    if (!mxRecords || mxRecords.length === 0) {
      return false;
    }

    // Sort by priority (lowest priority number is highest preference)
    mxRecords.sort((a, b) => a.priority - b.priority);
    const primaryExchange = mxRecords[0].exchange;

    // 2. Connect to the MX server via TCP on port 25 to perform SMTP validation
    return new Promise((resolve) => {
      const socket = net.createConnection(25, primaryExchange);
      socket.setTimeout(4000); // 4 seconds timeout

      let stage = 0;
      let ended = false;

      const finish = (result) => {
        if (ended) return;
        ended = true;
        socket.destroy();
        resolve(result);
      };

      socket.on('connect', () => {
        // Connected, waiting for server greeting (stage 0)
      });

      socket.on('data', (data) => {
        const response = data.toString();
        const code = parseInt(response.substring(0, 3), 10);

        if (stage === 0) {
          // Greeting received, should be 220
          if (code === 220) {
            socket.write(`EHLO solyug.com\r\n`);
            stage = 1;
          } else {
            finish(true); // Fail-safe fallback: assume valid to prevent blocking if handshake greeting differs
          }
        } else if (stage === 1) {
          // EHLO response received, should be 250
          if (code === 250) {
            socket.write(`MAIL FROM:<verify@solyug.com>\r\n`);
            stage = 2;
          } else {
            finish(true); // Fail-safe
          }
        } else if (stage === 2) {
          // MAIL FROM response received, should be 250
          if (code === 250) {
            socket.write(`RCPT TO:<${email}>\r\n`);
            stage = 3;
          } else {
            finish(true); // Fail-safe
          }
        } else if (stage === 3) {
          // RCPT TO response received!
          // 250/251 = OK (mailbox exists)
          if (code === 250 || code === 251) {
            finish(true);
          } else if (code === 550 || code === 551 || code === 554) {
            // 550/551/554 = Explicit mailbox not found / User unknown
            finish(false);
          } else {
            // Other codes (e.g. 450 greylisting, etc.): fallback to true to prevent false negatives
            finish(true);
          }
        }
      });

      socket.on('error', (err) => {
        // Fallback to true if TCP connection fails (e.g. port 25 blocked by local ISP)
        finish(true);
      });

      socket.on('timeout', () => {
        // Fallback to true on timeout
        finish(true);
      });
    });
  } catch (err) {
    return true; // Fallback to true on DNS failure
  }
};


// Password complexity helper (min 6 chars, or follow admin rules)
const validatePassword = (password) => {
  const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;
  return passwordRegex.test(password);
};

// GST Validation Regex: 15 chars, starting with 2 digits state code, etc.
const GST_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/i;

// Helper to log user audit actions
const logUserAudit = async (req, action, details) => {
  try {
    if (!req.admin) {
      return; // Skip Admin AuditLog for B2C user profile updates
    }
    await AuditLog.create({
      adminId: req.admin._id,
      adminEmail: req.admin.email,
      adminName: req.admin.name,
      adminRole: req.admin.role,
      action: action, // e.g. 'USER_CREATED', 'USER_UPDATED', etc.
      details: details,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent']
    });
  } catch (error) {
    console.error('User Audit Logging failed:', error.message);
  }
};

// 1. Create User (SUPER_ADMIN only)
export const createUser = async (req, res, next) => {
  try {
    const {
      full_name,
      company_name,
      email,
      country_code,
      mobile_number,
      registered_address,
      password,
      gst,
      is_email_verified,
      is_mobile_verified,
      isActive
    } = req.body;

    // Field Validations
    if (!full_name || !company_name || !email || !mobile_number || !registered_address || !password || !gst) {
      return res.status(400).json({ message: 'All required fields must be provided.' });
    }

    // Password validation
    if (!validatePassword(password)) {
      return res.status(400).json({
        message: 'Password must be at least 8 characters long, and contain at least one uppercase letter, one lowercase letter, and one number.'
      });
    }

    // GST regex check
    if (!GST_REGEX.test(gst)) {
      return res.status(400).json({ message: 'Invalid GST identification number format.' });
    }

    // Check unique email (globally across User and Admin)
    const emailExists = await User.findOne({ email: email.toLowerCase() })
    || await Admin.findOne({ email: email.toLowerCase() });
    if (emailExists) {
      return res.status(400).json({ message: 'An account with this email address already exists.' });
    }

    // Check unique GST
    const gstExists = await User.findOne({ gst: gst.toUpperCase() });
    if (gstExists) {
      return res.status(400).json({ message: 'A company with this GST number already exists.' });
    }

    // Logo upload handler
    let company_logo = '';
    if (req.file) {
      company_logo = `/uploads/${req.file.filename}`;
    }

    const user = await User.create({
      full_name,
      company_name,
      email: email.toLowerCase(),
      country_code: country_code || '+91',
      mobile_number,
      registered_address,
      password,
      gst: gst.toUpperCase(),
      company_logo,
      is_email_verified: is_email_verified === 'true' || is_email_verified === true,
      is_mobile_verified: is_mobile_verified === 'true' || is_mobile_verified === true,
      isActive: isActive === 'true' || isActive === true
    });

    // user profile address book creation logic for new user
const addressObj = {
  fullName: user.full_name,
  companyName: user.company_name || '',
  email: user.email,
  mobileNumber: String(user.mobile_number),
  gstNumber: user.gst || '',
  country: 'India',
  state: '',
  city: '',
  pincode: '',
  fullAddress: registered_address.trim()
};

await Address.create({
  userId: user._id,
  type: 'Billing',
  address: JSON.stringify(addressObj),
  isDefault: true
});


    // Audit log
    await logUserAudit(
      req,
      'USER_CREATED',
      `User: ${user.full_name} (${user.email}) from ${user.company_name} created by ${req.admin.name} (${req.admin.role}).`
    );

    const created = await User.findById(user._id).select('-password');
    return res.status(201).json(created);
  } catch (error) {
    next(error);
  }
};

// 2. Get Users (ADMIN/SUPER_ADMIN)
export const getUsers = async (req, res, next) => {
  try {
    const { search, isActive, is_email_verified, is_mobile_verified, sort, page = 1, limit = 10 } = req.query;

    let query = { isDeleted: { $ne: true } };

    // Search filter: Name, Company, Email, Mobile, GST
    if (search && search.trim()) {
      const searchRegex = new RegExp(search.trim(), 'i');
      const numericSearch = Number(search.trim());

      query.$or = [
        { full_name: searchRegex },
        { company_name: searchRegex },
        { email: searchRegex },
        { gst: searchRegex }
      ];

      if (!isNaN(numericSearch)) {
        query.$or.push({ mobile_number: numericSearch });
      }
    }

    // Filter by Active/Inactive status
    if (isActive !== undefined && isActive !== 'All') {
      query.isActive = isActive === 'true';
    }

    // Filter by Email Verification
    if (is_email_verified !== undefined && is_email_verified !== 'All') {
      query.is_email_verified = is_email_verified === 'true';
    }

    // Filter by Mobile Verification
    if (is_mobile_verified !== undefined && is_mobile_verified !== 'All') {
      query.is_mobile_verified = is_mobile_verified === 'true';
    }

    // Sorting
    let sortQuery = { createdAt: -1 }; // default: newest first
    if (sort) {
      if (sort === 'nameAsc') sortQuery = { full_name: 1 };
      else if (sort === 'nameDesc') sortQuery = { full_name: -1 };
      else if (sort === 'companyAsc') sortQuery = { company_name: 1 };
      else if (sort === 'companyDesc') sortQuery = { company_name: -1 };
      else if (sort === 'gstAsc') sortQuery = { gst: 1 };
      else if (sort === 'gstDesc') sortQuery = { gst: -1 };
      else if (sort === 'newest') sortQuery = { createdAt: -1 };
      else if (sort === 'oldest') sortQuery = { createdAt: 1 };
    }

    // Pagination
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    const totalUsers = await User.countDocuments(query);
    const users = await User.find(query)
      .select('-password')
      .sort(sortQuery)
      .skip(skip)
      .limit(limitNum);

    return res.status(200).json({
      users,
      page: pageNum,
      totalPages: Math.ceil(totalUsers / limitNum),
      totalUsers
    });
  } catch (error) {
    next(error);
  }
};

// 3. Get User By ID (ADMIN/SUPER_ADMIN)
export const getUserById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const user = await User.findOne({ _id: id, isDeleted: { $ne: true } }).select('-password');

    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    return res.status(200).json(user);
  } catch (error) {
    next(error);
  }
};

// 4. Update User details (ADMIN/SUPER_ADMIN)
export const updateUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      full_name,
      company_name,
      email,
      country_code,
      mobile_number,
      registered_address,
      gst,
      is_email_verified,
      is_mobile_verified,
      isActive
    } = req.body;

    const user = await User.findOne({ _id: id, isDeleted: { $ne: true } });
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    // Access check: B2C users can only update their own profile
    if (req.user && req.user._id.toString() !== id) {
      return res.status(403).json({ message: 'Access denied: Users can only update their own profile.' });
    }

    // Validate email uniqueness if changing email
    if (email && email.toLowerCase() !== user.email) {
      const emailExists = await User.findOne({ email: email.toLowerCase() }) || await Admin.findOne({ email: email.toLowerCase() });
      if (emailExists) {
        return res.status(400).json({ message: 'An account with this email address already exists.' });
      }
      user.email = email.toLowerCase();
    }

    // Validate GST uniqueness if changing GST
if (gst && gst.toUpperCase() !== user.gst) {
  if (!GST_REGEX.test(gst)) {
    return res.status(400).json({ message: 'Invalid GST identification number format.' });
  }
  const gstExists = await User.findOne({ gst: gst.toUpperCase() });
  if (gstExists) {
    return res.status(400).json({ message: 'A company with this GST number already exists.' });
  }
  
  const newGst = gst.toUpperCase();
  user.gst = newGst;

  // Sync GST in all existing Address Book entries for this user
  try {
    const userAddresses = await Address.find({ userId: user._id });
    for (const addr of userAddresses) {
      try {
        const parsed = JSON.parse(addr.address);
        parsed.gstNumber = newGst; // Set new GST inside address details
        addr.address = JSON.stringify(parsed);
        await addr.save();
      } catch (jsonErr) {
        console.error(`Failed to parse address JSON for ${addr._id}:`, jsonErr.message);
      }
    }
  } catch (syncErr) {
    console.error("Failed to sync GST with address book:", syncErr.message);
  }
}


    if (full_name !== undefined) user.full_name = full_name;
    if (company_name !== undefined) user.company_name = company_name;
    if (country_code !== undefined) user.country_code = country_code;
    if (registered_address !== undefined) {
  user.registered_address = registered_address;
  
  // user addbres book update/crate
  const addressObj = {
    fullName: user.full_name,
    companyName: user.company_name || '',
    email: user.email,
    mobileNumber: String(user.mobile_number),
    gstNumber: user.gst || '',
    country: 'India',
    state: '',
    city: '',
    pincode: '',
    fullAddress: registered_address.trim()
  };

  // check default Billing address
  const existingAddress = await Address.findOne({ userId: user._id, type: 'Billing' });
  if (existingAddress) {
    existingAddress.address = JSON.stringify(addressObj);
    await existingAddress.save();
  } else {
    await Address.create({
      userId: user._id,
      type: 'Billing',
      address: JSON.stringify(addressObj),
      isDefault: true
    });
  }
}

    if (mobile_number !== undefined) user.mobile_number = mobile_number;
    if (registered_address !== undefined) user.registered_address = registered_address;

    // Permissions check: B2C users vs Admin role constraints
    if (req.user) {
      if (is_email_verified !== undefined || is_mobile_verified !== undefined || isActive !== undefined) {
        return res.status(403).json({ message: 'Access denied: Users cannot alter verification or active states.' });
      }
    } else if (req.admin) {
      if (req.admin.role !== 'SUPER_ADMIN') {
        if (is_email_verified !== undefined && (is_email_verified === 'true' || is_email_verified === true) !== user.is_email_verified) {
          return res.status(403).json({ message: 'Standard admins cannot verify or alter email status.' });
        }
        if (is_mobile_verified !== undefined && (is_mobile_verified === 'true' || is_mobile_verified === true) !== user.is_mobile_verified) {
          return res.status(403).json({ message: 'Standard admins cannot verify or alter mobile status.' });
        }
      } else {
        if (is_email_verified !== undefined) user.is_email_verified = is_email_verified === 'true' || is_email_verified === true;
        if (is_mobile_verified !== undefined) user.is_mobile_verified = is_mobile_verified === 'true' || is_mobile_verified === true;
      }

      // Toggling active/inactive is allowed for ADMIN and SUPER_ADMIN
      if (isActive !== undefined) {
        user.isActive = isActive === 'true' || isActive === true;
      }
    }

    // Logo upload
    if (req.file) {
      user.company_logo = `/uploads/${req.file.filename}`;
    }

    await user.save();

    // Log user activity
    try {
      const parsed = parseUAString(req.headers['user-agent'] || '');
      await UserActivity.create({
        userId: user._id,
        action: 'PROFILE_UPDATED',
        deviceInfo: parsed.device,
        browserInfo: parsed.browser,
        userAgent: req.headers['user-agent'] || '',
        ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress || ''
      });
    } catch (actErr) {
      console.error('Failed to log PROFILE_UPDATED activity:', actErr.message);
    }

    // Audit log
    await logUserAudit(
      req,
      'USER_UPDATED',
      `User profile updated: ${user.full_name} (${user.email}). Active: ${user.isActive}, Email Verified: ${user.is_email_verified}, Mobile Verified: ${user.is_mobile_verified}.`
    );

    const updated = await User.findById(user._id).select('-password');
    return res.status(200).json(updated);
  } catch (error) {
    next(error);
  }
};

// 5. Toggle Active/Inactive Status (ADMIN/SUPER_ADMIN)
export const toggleUserStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const user = await User.findOne({ _id: id, isDeleted: { $ne: true } });

    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    user.isActive = !user.isActive;
    await user.save();

    const action = user.isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED';
    await logUserAudit(
      req,
      action,
      `User: ${user.full_name} (${user.email}) set to ${user.isActive ? 'Active' : 'Inactive'} status by ${req.admin.name}.`
    );

    return res.status(200).json({
      message: `User accounts successfully ${user.isActive ? 'activated' : 'deactivated'}.`,
      isActive: user.isActive
    });
  } catch (error) {
    next(error);
  }
};

// 6. Reset User Password (SUPER_ADMIN only)
export const resetUserPassword = async (req, res, next) => {
  try {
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

    const user = await User.findOne({ _id: id, isDeleted: { $ne: true } });
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    user.password = password; // pre-save hook will hash it
    await user.save();

    await logUserAudit(
      req,
      'USER_PASSWORD_RESET',
      `Manual password reset override for B2B user: ${user.full_name} (${user.email}) successfully done.`
    );

    return res.status(200).json({ message: 'User password reset override successfully completed.' });
  } catch (error) {
    next(error);
  }
};

// 7. Verify User Email (SUPER_ADMIN only)
export const verifyUserEmail = async (req, res, next) => {
  try {
    const { id } = req.params;
    const user = await User.findOne({ _id: id, isDeleted: { $ne: true } });

    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    user.is_email_verified = !user.is_email_verified;
    await user.save();

    await logUserAudit(
      req,
      'USER_EMAIL_VERIFIED_TOGGLE',
      `User: ${user.full_name} email verification status set to ${user.is_email_verified}.`
    );

    return res.status(200).json({
      message: `Email verification status updated to ${user.is_email_verified}.`,
      is_email_verified: user.is_email_verified
    });
  } catch (error) {
    next(error);
  }
};

// 8. Verify User Mobile (SUPER_ADMIN only)
export const verifyUserMobile = async (req, res, next) => {
  try {
    const { id } = req.params;
    const user = await User.findOne({ _id: id, isDeleted: { $ne: true } });

    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    user.is_mobile_verified = !user.is_mobile_verified;
    await user.save();

    await logUserAudit(
      req,
      'USER_MOBILE_VERIFIED_TOGGLE',
      `User: ${user.full_name} mobile verification status set to ${user.is_mobile_verified}.`
    );

    return res.status(200).json({
      message: `Mobile verification status updated to ${user.is_mobile_verified}.`,
      is_mobile_verified: user.is_mobile_verified
    });
  } catch (error) {
    next(error);
  }
};

// 9. Soft Delete User (SUPER_ADMIN only)
export const softDeleteUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    const user = await User.findOne({ _id: id, isDeleted: { $ne: true } });

    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    user.isDeleted = true;
    user.isActive = false; // deactivate on deletion
    user.deletedAt = new Date();
    user.deletedBy = req.admin._id;
    await user.save();

    await logUserAudit(
      req,
      'USER_SOFT_DELETED',
      `Soft deleted user account: ${user.full_name} (${user.email}).`
    );

    return res.status(200).json({ message: 'User account successfully soft deleted.' });
  } catch (error) {
    next(error);
  }
};

// 10. Restore User (SUPER_ADMIN only)
export const restoreUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    const user = await User.findOne({ _id: id, isDeleted: true });

    if (!user) {
      return res.status(404).json({ message: 'Deleted user not found.' });
    }

    user.isDeleted = false;
    user.isActive = true; // reactivate on restore
    user.deletedAt = null;
    user.deletedBy = null;
    await user.save();

    await logUserAudit(
      req,
      'USER_RESTORED',
      `Restored B2B user account: ${user.full_name} (${user.email}).`
    );

    return res.status(200).json({ message: 'User account successfully restored.' });
  } catch (error) {
    next(error);
  }
};

// 11. Permanent Delete User (SUPER_ADMIN only)
export const permanentDeleteUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    // Find regardless of soft delete state
    const user = await User.findById(id);

    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    await User.findByIdAndDelete(id);

    await logUserAudit(
      req,
      'USER_PERMANENTLY_DELETED',
      `Permanently removed B2B user from DB: ${user.full_name} (${user.email}).`
    );

    return res.status(200).json({ message: 'User account permanently removed from database.' });
  } catch (error) {
    next(error);
  }
};

// 12. Get Deleted Users (SUPER_ADMIN only)
export const getDeletedUsers = async (req, res, next) => {
  try {
    const { search, sort, page = 1, limit = 10 } = req.query;

    let query = { isDeleted: true };

    if (search && search.trim()) {
      const searchRegex = new RegExp(search.trim(), 'i');
      query.$or = [
        { full_name: searchRegex },
        { company_name: searchRegex },
        { email: searchRegex },
        { gst: searchRegex }
      ];
    }

    let sortQuery = { deletedAt: -1 };
    if (sort) {
      if (sort === 'nameAsc') sortQuery = { full_name: 1 };
      else if (sort === 'nameDesc') sortQuery = { full_name: -1 };
      else if (sort === 'companyAsc') sortQuery = { company_name: 1 };
      else if (sort === 'companyDesc') sortQuery = { company_name: -1 };
      else if (sort === 'gstAsc') sortQuery = { gst: 1 };
      else if (sort === 'gstDesc') sortQuery = { gst: -1 };
      else if (sort === 'deletedNewest') sortQuery = { deletedAt: -1 };
      else if (sort === 'deletedOldest') sortQuery = { deletedAt: 1 };
    }

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    const totalUsers = await User.countDocuments(query);
    const users = await User.find(query)
      .populate('deletedBy', 'name email')
      .select('-password')
      .sort(sortQuery)
      .skip(skip)
      .limit(limitNum);

    return res.status(200).json({
      users,
      page: pageNum,
      totalPages: Math.ceil(totalUsers / limitNum),
      totalUsers
    });
  } catch (error) {
    next(error);
  }
};

export const loginUser = async (req, res, next) => {
  const { email } = req.body;

  // if (!email || !password) {
  //   return res.status(400).json({ message: 'Email and password are required.' });
  // }

  try {
    const user = await User.findOne({ email: email.toLowerCase(), isDeleted: false });

    if (!user) {
      return res.status(401).json({ message: 'Invalid email.' });
    }

    // if (user.authProvider === 'google') {
    //   return res.status(400).json({ message: 'This email is registered using Google Sign-In. Please sign in with Google.' });
    // }

    // if (!(await user.comparePassword(password))) {
    //   return res.status(401).json({ message: 'Invalid email or password.' });
    // }

    if (!user.isActive) {
      return res.status(403).json({ message: 'Account is deactivated. Please contact support.' });
    }

    // Check if email is verified
    if (!user.is_email_verified) {
      // Generate OTP
      const rawOtp = generateOTP();
      console.log(`[DEV_LOG] Generated User Login OTP: ${rawOtp}`);
      const salt = await bcrypt.genSalt(10);
      user.otp = await bcrypt.hash(rawOtp, salt);
      user.otpExpires = new Date(Date.now() + 10 * 60 * 1000);
      user.otpAttempts = 0;
      await user.save();

      // Send verification email
      await sendEmail({
        to: user.email,
        subject: 'Verify Your Email - Solyug Energy',
        text: `Your email verification code is: ${rawOtp}. This code is valid for 10 minutes.`,
        html: `
          <div style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #eee; border-radius: 10px; max-width: 500px;">
            <h2 style="color: #2563eb; margin-bottom: 20px;">Solyug Energy</h2>
            <p>Hello <strong>${user.full_name}</strong>,</p>
            <p>Your account is not verified yet. Please use the following 6-digit verification code to complete your login and verify your email address:</p>
            <div style="font-size: 28px; font-weight: bold; letter-spacing: 4px; color: #1e293b; padding: 15px 0; text-align: center; border-radius: 5px; background: #f8fafc; margin: 20px 0;">
               ${rawOtp}
            </div>
            <p style="font-size: 12px; color: #64748b;">This code is valid for exactly <strong>10 minutes</strong>.</p>
          </div>
        `
      });

      return res.status(200).json({
        message: 'Account not verified. Verification OTP sent to your email.',
        email: user.email,
        needsVerification: true
      });
    }

    // Generate JWT token
    // const token = jwt.sign(
    //   { id: user._id, email: user.email, name: user.full_name, role: 'USER' },
    //   process.env.JWT_SECRET,
    //   { expiresIn: '7d' }
    // );

    // Log user activity
    // try {
    //   const parsed = parseUAString(req.headers['user-agent'] || '');
    //   await UserActivity.create({
    //     userId: user._id,
    //     action: 'LOGIN',
    //     deviceInfo: parsed.device,
    //     browserInfo: parsed.browser,
    //     userAgent: req.headers['user-agent'] || '',
    //     ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress || ''
    //   });
    // } catch (actErr) {
    //   console.error('Failed to log LOGIN activity in loginUser:', actErr.message);
    // }

    // return res.status(200).json({
    //   message: 'Login successful.',
    //   token,
    //   user: {
    //     id: user._id,
    //     full_name: user.full_name,
    //     company_name: user.company_name,
    //     email: user.email,
    //     mobile_number: user.mobile_number,
    //     // registered_address: user.registered_address,
    //     // gst: user.gst,
    //     isActive: user.isActive,
    //     is_email_verified: user.is_email_verified
    //   }
    // });

    // Generate Login OTP
const rawOtp = generateOTP();

const salt = await bcrypt.genSalt(10);

user.otp = await bcrypt.hash(rawOtp, salt);
user.otpExpires = new Date(Date.now() + 10 * 60 * 1000);
user.otpAttempts = 0;

await user.save();

await sendEmail({
  to: user.email,
  subject: "Your Login OTP - Solyug Energy",
  text: `Your login OTP is ${rawOtp}`,
  html: `
    <div style="font-family: Arial, sans-serif">
      <h2>Solyug Energy</h2>
      <p>Hello ${user.full_name},</p>

      <p>Your Login OTP is</p>

      <h1 style="letter-spacing:5px">
        ${rawOtp}
      </h1>

      <p>This OTP is valid for 10 minutes.</p>
    </div>
  `
});

return res.status(200).json({
  success: true,
  message: "OTP sent successfully.",
  email: user.email
});

  } catch (error) {
    next(error);
  }
};

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

export const googleLoginUser = async (req, res, next) => {
  const { token } = req.body;

  if (!token) {
    return res.status(400).json({ message: 'Google token is required.' });
  }

  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: token,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();
    if (!payload || !payload.email) {
      return res.status(400).json({ message: 'Invalid token payload.' });
    }

    const email = payload.email.toLowerCase();
    let user = await User.findOne({ email, isDeleted: false });

    if (user) {
      if (!user.isActive) {
        return res.status(403).json({ message: 'Account is deactivated. Please contact support.' });
      }

      // Link Google account if not linked
      if (!user.googleId) {
        user.googleId = payload.sub;
      }

      // Agar pehle Local tha to dono allow karo
      if (user.authProvider === "local") {
        user.authProvider = "both";
      }

      user.is_email_verified = true;

      if (payload.picture && !user.avatar) {
        user.avatar = payload.picture;
      }

      await user.save();
    } else {
      // Create new user (mobile_number and password are not required for google authProvider)
      user = await User.create({
        full_name: payload.name || 'Google User',
        email,
        googleId: payload.sub,
        authProvider: 'google',
        is_email_verified: true,
        avatar: payload.picture,
        isActive: true,
        gst: "",
        company_name: "",
        registered_address: "",
        mobile_number: ""
      });
    }

    // Generate JWT token
    const jwtToken = jwt.sign(
      { id: user._id, email: user.email, name: user.full_name, role: 'USER' },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    // Log user activity
    try {
      const parsed = parseUAString(req.headers['user-agent'] || '');
      await UserActivity.create({
        userId: user._id,
        action: 'LOGIN',
        deviceInfo: parsed.device,
        browserInfo: parsed.browser,
        userAgent: req.headers['user-agent'] || '',
        ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress || ''
      });
    } catch (actErr) {
      console.error('Failed to log LOGIN activity in googleLoginUser:', actErr.message);
    }

    return res.status(200).json({
      message: 'Login successful.',
      token: jwtToken,
      user: {
        id: user._id,
        full_name: user.full_name,
        company_name: user.company_name,
        email: user.email,
        mobile_number: user.mobile_number,
        isActive: user.isActive,
        is_email_verified: user.is_email_verified
      }
    });
  } catch (error) {
    next(error);
  }
};

export const registerUser = async (req, res, next) => {
  try {
    const {
      full_name,
      company_name,
      email,
      mobile_number,
      country_code,
      gst
    } = req.body;

    // const registered_address = req.body.registered_address || req.body.address;

    const trimName = full_name ? full_name.toString().trim() : '';
    const trimCompany = company_name ? company_name.toString().trim() : '';
    const trimEmail = email ? email.toString().trim().toLowerCase() : '';
    const trimMobile = mobile_number ? mobile_number.toString().replace(/\s+/g, '') : '';
    // const trimAddress = registered_address ? registered_address.toString().trim() : '';
    const sanitizedGst = gst ? gst.toString().replace(/\s+/g, '').toUpperCase() : '';

    if (!trimName || !trimEmail || !trimMobile) {
      return res.status(400).json({ message: 'All fields are required and cannot be blank spaces.' });
    }

    if (trimName.length < 3) {
      return res.status(400).json({ message: 'Full Name must be at least 3 characters long.' });
    }

    // if (trimCompany.length < 3) {
    //   return res.status(400).json({ message: 'Company Name must be at least 3 characters long.' });
    // }

    // if (trimAddress.length < 10) {
    //   return res.status(400).json({ message: 'Registered Address must be at least 10 characters long.' });
    // }

    // if (password !== confirmPassword) {
    //   return res.status(400).json({ message: 'Passwords do not match.' });
    // }

    // // Validate password complexity
    // if (!validatePassword(password)) {
    //   return res.status(400).json({
    //     message: 'Password must be at least 8 characters long, and contain at least one uppercase letter, one lowercase letter, and one number.'
    //   });
    // }

    // Validate email format
    const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!EMAIL_REGEX.test(trimEmail)) {
      return res.status(400).json({ message: 'Invalid email address format.' });
    }

    // Verify email is real (MX record & mailbox check)
    const isRealEmail = await verifyMailbox(trimEmail);
    if (!isRealEmail) {
      return res.status(400).json({ message: 'The email address is invalid, does not exist, or cannot receive emails.' });
    }

    // Validate country code format if provided
    const code = country_code || '+91';
    if (!/^\+\d{1,4}$/.test(code)) {
      return res.status(400).json({ message: 'Invalid country code format.' });
    }

    // Validate mobile number: check if it matches country code rules
    if (code === '+91') {
      if (!/^[6-9]\d{9}$/.test(trimMobile)) {
        return res.status(400).json({ message: 'Mobile number must be a valid 10-digit Indian mobile number (e.g. 9876543210).' });
      }
    } else {
      if (!/^\d{7,15}$/.test(trimMobile)) {
        return res.status(400).json({ message: 'Mobile number must be a valid number of 7 to 15 digits.' });
      }
    }

    // Validate GST format
    // if (!GST_REGEX.test(sanitizedGst)) {
    //   return res.status(400).json({ message: 'Invalid GST identification number format.' });
    // }

    // Check unique email (globally across User and Admin)
    const emailExists = await User.findOne({ email: trimEmail }) || await Admin.findOne({ email: trimEmail });
    // if (emailExists) {
    //   return res.status(400).json({ message: 'An account with this email address already exists.' });
    // }

    // Check unique GST
    // const gstExists = await User.findOne({ gst: sanitizedGst });
    // if (gstExists) {
    //   return res.status(400).json({ message: 'A company with this GST number already exists.' });
    // }

    // Generate OTP
    const rawOtp = generateOTP();
    console.log(`[DEV_LOG] Generated User Register OTP: ${rawOtp}`);
    const salt = await bcrypt.genSalt(10);
    const hashedOtp = await bcrypt.hash(rawOtp, salt);

    const user = await User.create({
      full_name: trimName,
      company_name: trimCompany,
      email: trimEmail,
      country_code: code,
      mobile_number: parseInt(trimMobile),
      //     registered_address: trimAddress,
      // gst: sanitizedGst,
      // password, // will be hashed by User model pre-save hook
      otp: hashedOtp,
      otpExpires: new Date(Date.now() + 10 * 60 * 1000),
      otpAttempts: 0,
      is_email_verified: false,
      isActive: true
    });

    // Send verification email
    await sendEmail({
      to: user.email,
      subject: 'Verify Your Email - Solyug Energy',
      text: `Your email verification code is: ${rawOtp}. This code is valid for 10 minutes.`,
      html: `
        <div style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #eee; border-radius: 10px; max-width: 500px;">
          <h2 style="color: #2563eb; margin-bottom: 20px;">Solyug Energy</h2>
          <p>Hello <strong>${user.full_name}</strong>,</p>
          <p>Thank you for registering your business account. Please use the following 6-digit verification code to verify your email address:</p>
          <div style="font-size: 28px; font-weight: bold; letter-spacing: 4px; color: #1e293b; padding: 15px 0; text-align: center; border-radius: 5px; background: #f8fafc; margin: 20px 0;">
             ${rawOtp}
          </div>
          <p style="font-size: 12px; color: #64748b;">This code is valid for exactly <strong>10 minutes</strong>.</p>
        </div>
      `
    });

    return res.status(201).json({
      message: 'Registration successful. OTP sent to your email.',
      email: user.email,
      needsVerification: true
    });
  } catch (error) {
    next(error);
  }
};

export const verifyOtpUser = async (req, res, next) => {
  const { email, otp } = req.body;

  if (!email || !otp) {
    return res.status(400).json({
      message: "Email and OTP are required."
    });
  }

  try {
    const user = await User.findOne({
      email: email.toLowerCase(),
      isDeleted: false
    });

    if (!user) {
      return res.status(404).json({
        message: "User not found."
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        message: "Account is deactivated."
      });
    }

    if (!user.otp) {
      return res.status(400).json({
        message: "No active OTP found."
      });
    }

    if (user.otpExpires < Date.now()) {
      user.otp = undefined;
      user.otpExpires = undefined;
      user.otpAttempts = 0;

      await user.save();

      return res.status(400).json({
        message: "OTP has expired. Please request a new OTP."
      });
    }

    if (user.otpAttempts >= 3) {
      user.otp = undefined;
      user.otpExpires = undefined;
      user.otpAttempts = 0;

      await user.save();

      return res.status(400).json({
        message: "Maximum OTP attempts exceeded. Please request a new OTP."
      });
    }

    const isMatch = await user.compareOtp(otp);

    if (!isMatch) {
      user.otpAttempts += 1;
      await user.save();

      return res.status(400).json({
        message: `Invalid OTP. ${3 - user.otpAttempts} attempts remaining.`
      });
    }

    const alreadyVerified = user.is_email_verified;

    // Email verify only once
    user.is_email_verified = true;

    // Clear OTP
    user.otp = undefined;
    user.otpExpires = undefined;
    user.otpAttempts = 0;

    await user.save();

    // Generate JWT
    const token = jwt.sign(
      {
        id: user._id,
        email: user.email,
        name: user.full_name,
        role: "USER"
      },
      process.env.JWT_SECRET,
      {
        expiresIn: "7d"
      }
    );

    // Activity Log
    try {
      const parsed = parseUAString(req.headers["user-agent"] || "");

      await UserActivity.create({
        userId: user._id,
        action: "LOGIN",
        deviceInfo: parsed.device,
        browserInfo: parsed.browser,
        userAgent: req.headers["user-agent"] || "",
        ipAddress:
          req.ip ||
          req.headers["x-forwarded-for"] ||
          req.socket.remoteAddress ||
          ""
      });
    } catch (err) {
      console.error("Failed to log LOGIN activity:", err.message);
    }

    return res.status(200).json({
      success: true,
      message: alreadyVerified
        ? "Login successful."
        : "Email verified and login successful.",
      token,
      user: {
        id: user._id,
        full_name: user.full_name,
        company_name: user.company_name,
        email: user.email,
        mobile_number: user.mobile_number,
        registered_address: user.registered_address,
        gst: user.gst,
        authProvider: user.authProvider,
        is_email_verified: user.is_email_verified,
        is_mobile_verified: user.is_mobile_verified,
        isActive: user.isActive
      }
    });

  } catch (error) {
    next(error);
  }
};

export const resendOtpUser = async (req, res, next) => {
  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ message: 'Email address is required.' });
  }

  try {
    const user = await User.findOne({ email: email.toLowerCase(), isDeleted: false });

    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    if (!user.isActive) {
      return res.status(403).json({ message: 'Account is deactivated.' });
    }

    const rawOtp = generateOTP();
    console.log(`[DEV_LOG] Generated User Resend OTP: ${rawOtp}`);
    const salt = await bcrypt.genSalt(10);
    user.otp = await bcrypt.hash(rawOtp, salt);
    user.otpExpires = new Date(Date.now() + 10 * 60 * 1000);
    user.otpAttempts = 0;
    await user.save();

    await sendEmail({
      to: user.email,
      subject: 'Verify Your Email - Solyug Energy',
      text: `Your email verification code is: ${rawOtp}. This code is valid for 10 minutes.`,
      html: `
        <div style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #eee; border-radius: 10px; max-width: 500px;">
          <h2 style="color: #2563eb; margin-bottom: 20px;">Solyug Energy</h2>
          <p>Hello <strong>${user.full_name}</strong>,</p>
          <p>Please use the following 6-digit verification code to verify your email address:</p>
          <div style="font-size: 28px; font-weight: bold; letter-spacing: 4px; color: #1e293b; padding: 15px 0; text-align: center; border-radius: 5px; background: #f8fafc; margin: 20px 0;">
             ${rawOtp}
          </div>
          <p style="font-size: 12px; color: #64748b;">This code is valid for exactly <strong>10 minutes</strong>.</p>
        </div>
      `
    });

    return res.status(200).json({ message: 'Verification OTP has been resent to your email.' });
  } catch (error) {
    next(error);
  }
};

export const getUserProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select('-password');
    if (!user) {
      return res.status(404).json({ message: 'User profile not found.' });
    }
    return res.status(200).json(user);
  } catch (error) {
    next(error);
  }
};

export const logoutUser = async (req, res, next) => {
  try {
    if (req.user) {
      const parsed = parseUAString(req.headers['user-agent'] || '');
      await UserActivity.create({
        userId: req.user._id,
        action: 'LOGOUT',
        deviceInfo: parsed.device,
        browserInfo: parsed.browser,
        userAgent: req.headers['user-agent'] || '',
        ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress || ''
      });
    }
    return res.status(200).json({ message: 'Logged out successfully.' });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// Forgot Password Flow
// ==========================================

export const forgotPasswordUser = async (req, res, next) => {
  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ message: 'Email address is required.' });
  }

  try {
    const user = await User.findOne({ email: email.toLowerCase(), isDeleted: false });

    if (!user) {
      return res.status(404).json({ message: 'User is not available' });
    }

    if (!user.isActive) {
      return res.status(403).json({ message: 'Account is deactivated.' });
    }

    const rawOtp = generateOTP();
    const salt = await bcrypt.genSalt(10);
    user.otp = await bcrypt.hash(rawOtp, salt);
    user.otpExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
    user.otpAttempts = 0;
    await user.save();

    await sendEmail({
      to: user.email,
      subject: 'Reset Your Password - Solyug Energy',
      text: `Hello ${user.full_name},\n\nWe received a request to reset your password.\nYour OTP is: ${rawOtp}\nThis OTP is valid for 10 minutes.\nIf you did not request this password reset, please ignore this email.\n\nThank you,\nSolyug Energy Team`,
      html: `
        <div style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #eee; border-radius: 10px; max-width: 500px;">
          <h2 style="color: #2563eb; margin-bottom: 20px;">Reset Your Password</h2>
          <p>Hello <strong>${user.full_name}</strong>,</p>
          <p>We received a request to reset your password.</p>
          <p>Your OTP is:</p>
          <div style="font-size: 28px; font-weight: bold; letter-spacing: 4px; color: #1e293b; padding: 15px 0; text-align: center; border-radius: 5px; background: #f8fafc; margin: 20px 0;">
             ${rawOtp}
          </div>
          <p style="font-size: 12px; color: #64748b;">This OTP is valid for exactly <strong>10 minutes</strong>.</p>
          <p>If you did not request this password reset, please ignore this email.</p>
          <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
          <p style="font-size: 12px; color: #94a3b8;">Thank you,<br/>Solyug Energy Team</p>
        </div>
      `
    });

    return res.status(200).json({ message: 'OTP sent successfully to your registered email.' });
  } catch (error) {
    next(error);
  }
};

export const verifyResetOtpUser = async (req, res, next) => {
  const { email, otp } = req.body;

  if (!email || !otp) {
    return res.status(400).json({ message: 'Email and OTP are required.' });
  }

  try {
    const user = await User.findOne({ email: email.toLowerCase(), isDeleted: false });

    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    if (!user.otp || !user.otpExpires) {
      return res.status(400).json({ message: 'No active OTP request found.' });
    }

    if (user.otpExpires < Date.now()) {
      user.otp = undefined;
      user.otpExpires = undefined;
      user.otpAttempts = 0;
      await user.save();
      return res.status(400).json({ message: 'OTP has expired. Please request a new one.' });
    }

    if (user.otpAttempts >= 5) {
      user.otp = undefined;
      user.otpExpires = undefined;
      user.otpAttempts = 0;
      await user.save();
      return res.status(400).json({ message: 'Maximum attempts exceeded. Please request a new OTP.' });
    }

    const isMatch = await bcrypt.compare(otp.toString(), user.otp);

    if (!isMatch) {
      user.otpAttempts += 1;
      await user.save();
      return res.status(400).json({ message: `Invalid OTP. You have ${5 - user.otpAttempts} attempts remaining.` });
    }

    // OTP is correct! Do NOT invalidate it yet, as the final resetPassword step needs it.
    return res.status(200).json({ message: 'OTP verified successfully.' });
  } catch (error) {
    next(error);
  }
};

export const resetPasswordUser = async (req, res, next) => {
  const { email, otp, password, confirmPassword } = req.body;

  if (!email || !otp || !password || !confirmPassword) {
    return res.status(400).json({ message: 'All fields are required.' });
  }

  if (password !== confirmPassword) {
    return res.status(400).json({ message: 'Passwords do not match.' });
  }

  const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#]).{8,}$/;
  if (!passwordRegex.test(password)) {
    return res.status(400).json({ message: 'Password must be at least 8 characters, with uppercase, lowercase, number, and special character.' });
  }

  try {
    const user = await User.findOne({ email: email.toLowerCase(), isDeleted: false });

    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    if (!user.otp || !user.otpExpires) {
      return res.status(400).json({ message: 'No active OTP request found.' });
    }

    if (user.otpExpires < Date.now()) {
      return res.status(400).json({ message: 'OTP has expired. Please request a new one.' });
    }

    const isMatch = await bcrypt.compare(otp.toString(), user.otp);

    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid OTP.' });
    }

    // Update password
    user.password = password; // mongoose pre-save hook will hash it

    // Clear OTP fields
    user.otp = undefined;
    user.otpExpires = undefined;
    user.otpAttempts = 0;

    await user.save();

    // Log the action
    try {
      const parsed = parseUAString(req.headers['user-agent'] || '');
      await UserActivity.create({
        userId: user._id,
        action: 'PASSWORD_RESET',
        deviceInfo: parsed.device,
        browserInfo: parsed.browser,
        userAgent: req.headers['user-agent'] || '',
        ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress || ''
      });
    } catch (actErr) {
      console.error('Failed to log PASSWORD_RESET activity:', actErr.message);
    }

    return res.status(200).json({ message: 'Password reset successfully. You can now log in.' });
  } catch (error) {
    next(error);
  }
};

export const submitContactForm = async (req, res, next) => {
  const { name, email, mobileNumber, subject, message } = req.body;
  if (!name || !email ||  !mobileNumber || !subject || !message) {
    return res.status(400).json({ message: 'All fields are required.' });
  }
  try {
    // 1. Fetch Admin Settings from DB
    const settings = await SiteSettings.findOne();
    const adminEmail = settings?.contactReceiverEmail || process.env.ADMIN_EMAIL || 'design@solyugenergy.com';
    // 2. Send inquiry email to Admin
    await sendEmail({
      to: adminEmail,
      subject: `New Contact Form Inquiry: ${subject}`,
      html: `
        <h3>New Contact Form Submission</h3>
        <p><strong>Name:</strong> ${name}</p>
        <p><strong>Email:</strong> ${email}</p>
        <p><strong>Mobile Number:</strong> ${mobileNumber}</p>
        <p><strong>Subject:</strong> ${subject}</p>
        <p><strong>Message:</strong></p>
        <blockquote style="background: #f9f9f9; padding: 15px; border-left: 4px solid #0056b3;">
          ${message.replace(/\n/g, '<br>')}
        </blockquote>
      `
    });
    // 3. Prepare Dynamic Auto-Reply Template for User
    let replySubject = settings?.contactAutoReplySubject || 'We received your inquiry - Solyug Energy';
    let replyBody = settings?.contactAutoReplyBody || `Hi {name},\n\nThank you for contacting us regarding "{subject}". We will reply soon.\n\nYour message:\n{message}`;
    // Replace Placeholders
    replySubject = replySubject.replace(/{name}/g, name).replace(/{subject}/g, subject);
    replyBody = replyBody
      .replace(/{name}/g, name)
      .replace(/{subject}/g, subject)
      .replace(/{message}/g, message);
    // Convert newlines to HTML <br>
    const formattedHtml = `
      <div style="font-family: Arial, sans-serif; font-size: 14px; color: #333; line-height: 1.6; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 8px;">
        ${replyBody.replace(/\n/g, '<br>')}
      </div>
    `;
    // 4. Send Auto-reply email to User
    await sendEmail({
      to: email,
      subject: replySubject,
      html: formattedHtml
    });
    return res.status(200).json({ message: 'Inquiry sent successfully.' });
  } catch (error) {
    console.error('Failed to process contact form:', error);
    next(error);
  }
};