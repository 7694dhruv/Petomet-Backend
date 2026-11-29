import UserActivity from '../models/UserActivity.js';
import User from '../models/User.js';
import Product from '../models/Product.js';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import Cart from '../models/Cart.js';

// User Agent regex parser helper
export const parseUAString = (ua) => {
  if (!ua) return { browser: 'Unknown', device: 'Desktop' };
  
  let browser = 'Unknown';
  let device = 'Desktop';

  // Extract browser
  if (ua.includes('Firefox')) browser = 'Firefox';
  else if (ua.includes('Chrome') && !ua.includes('Chromium') && !ua.includes('Edg')) browser = 'Chrome';
  else if (ua.includes('Safari') && !ua.includes('Chrome') && !ua.includes('Edg')) browser = 'Safari';
  else if (ua.includes('Edg')) browser = 'Edge';
  else if (ua.includes('MSIE') || ua.includes('Trident')) browser = 'Internet Explorer';
  else if (ua.includes('Opera') || ua.includes('OPR')) browser = 'Opera';

  // Extract device
  if (ua.includes('Mobi') || ua.includes('Android') || ua.includes('iPhone')) {
    device = 'Mobile';
    if (ua.includes('iPad') || ua.includes('Tablet')) {
      device = 'Tablet';
    }
  } else {
    device = 'Desktop';
  }

  return { browser, device };
};

// 1. Track User Activity (Public/Internal)
export const trackActivity = async (req, res, next) => {
  try {
    const {
      userId,
      action,
      searchKeyword,
      productId,
      orderId,
      deviceInfo,
      browserInfo
    } = req.body;

    if (!action) {
      return res.status(400).json({ message: 'Action type is required.' });
    }

    let finalUserId = userId || null;

    // Check if user is authenticated via Bearer token
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      try {
        const token = req.headers.authorization.split(' ')[1];
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        if (decoded && decoded.id) {
          finalUserId = decoded.id;
        }
      } catch (err) {
        // Silently ignore token verification issues for tracking
      }
    }

    const userAgent = req.headers['user-agent'] || '';
    const ipAddress = req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
    
    // Parse browser & device if not provided in payload
    let finalBrowser = browserInfo;
    let finalDevice = deviceInfo;

    if (!finalBrowser || !finalDevice) {
      const parsed = parseUAString(userAgent);
      if (!finalBrowser) finalBrowser = parsed.browser;
      if (!finalDevice) finalDevice = parsed.device;
    }

    const activity = await UserActivity.create({
      userId: finalUserId,
      action,
      searchKeyword: searchKeyword || null,
      productId: productId || null,
      orderId: orderId || null,
      deviceInfo: finalDevice,
      browserInfo: finalBrowser,
      userAgent,
      ipAddress
    });

    return res.status(201).json(activity);
  } catch (error) {
    next(error);
  }
};

// Sanitization helper based on role
const sanitizeLogsForRole = (logs, role) => {
  if (role === 'SUPER_ADMIN') return logs;

  // Redact sensitive details for standard Admin
  return logs.map(log => {
    const obj = log.toObject ? log.toObject() : log;
    obj.ipAddress = '[RESTRICTED]';
    obj.deviceInfo = '[RESTRICTED]';
    obj.browserInfo = '[RESTRICTED]';
    obj.userAgent = '[RESTRICTED]';
    return obj;
  });
};

// 2. Get Paginated Activity Logs (ADMIN/SUPER_ADMIN)
export const getActivityLogs = async (req, res, next) => {
  try {
    const {
      userId,
      action,
      productId,
      device,
      browser,
      startDate,
      endDate,
      search,
      sort = 'newest',
      page = 1,
      limit = 10
    } = req.query;

    let query = {};

    // Specific Filters
    if (userId) query.userId = userId;
    if (action && action !== 'All') query.action = action;
    if (productId) query.productId = productId;
    
    // Check if standard admin has restricted filters
    if (req.admin.role !== 'SUPER_ADMIN' && (device || browser)) {
      return res.status(403).json({ message: 'Standard admins cannot query restricted device or browser fields.' });
    }
    if (device) query.deviceInfo = device;
    if (browser) query.browserInfo = browser;

    // Date Range Matcher
    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) {
        const start = new Date(startDate);
        start.setUTCHours(0, 0, 0, 0);
        query.createdAt.$gte = start;
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setUTCHours(23, 59, 59, 999);
        query.createdAt.$lte = end;
      }
    }

    // Search Query (resolves matches on User Name, Company, Email, Product, Order ID, Keyword)
    if (search && search.trim()) {
      const searchRegex = new RegExp(search.trim(), 'i');
      
      // Look up matching users
      const matchingUsers = await User.find({
        $or: [
          { full_name: searchRegex },
          { company_name: searchRegex },
          { email: searchRegex }
        ]
      }).select('_id');
      const userIds = matchingUsers.map(u => u._id);

      // Look up matching products
      const matchingProducts = await Product.find({
        name: searchRegex
      }).select('_id');
      const productIds = matchingProducts.map(p => p._id);

      query.$or = [
        { orderId: searchRegex },
        { searchKeyword: searchRegex },
        { userId: { $in: userIds } },
        { productId: { $in: productIds } }
      ];
    }

    let sortQuery = { createdAt: -1 };
    if (sort === 'oldest') sortQuery = { createdAt: 1 };
    else if (sort === 'actionAsc') sortQuery = { action: 1 };
    else if (sort === 'actionDesc') sortQuery = { action: -1 };

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    const totalLogs = await UserActivity.countDocuments(query);
    const rawLogs = await UserActivity.find(query)
      .populate('userId', 'full_name company_name email')
      .populate('productId', 'name price SKU')
      .sort(sortQuery)
      .skip(skip)
      .limit(limitNum);

    const logs = sanitizeLogsForRole(rawLogs, req.admin.role);

    return res.status(200).json({
      logs,
      page: pageNum,
      totalPages: Math.ceil(totalLogs / limitNum),
      totalLogs
    });
  } catch (error) {
    next(error);
  }
};

// 3. User Activity History (ADMIN/SUPER_ADMIN)
export const getUserActivityHistory = async (req, res, next) => {
  try {
    const { userId } = req.params;
    const { page = 1, limit = 10 } = req.query;

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    // Check user exists
    const user = await User.findOne({ _id: userId, isDeleted: { $ne: true } }).select('-password');
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const totalLogs = await UserActivity.countDocuments({ userId });
    const rawLogs = await UserActivity.find({ userId })
      .populate('productId', 'name price SKU')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum);

    const logs = sanitizeLogsForRole(rawLogs, req.admin.role);

    return res.status(200).json({
      user,
      logs,
      page: pageNum,
      totalPages: Math.ceil(totalLogs / limitNum),
      totalLogs
    });
  } catch (error) {
    next(error);
  }
};

// 4. Most Searched Keywords (ADMIN/SUPER_ADMIN)
export const getMostSearchedKeywords = async (req, res, next) => {
  try {
    const keywords = await UserActivity.aggregate([
      {
        $match: {
          action: 'SEARCH',
          searchKeyword: { $ne: null, $ne: '' }
        }
      },
      {
        $group: {
          _id: { $toLower: '$searchKeyword' },
          keyword: { $first: '$searchKeyword' },
          totalSearches: { $sum: 1 }
        }
      },
      {
        $sort: { totalSearches: -1 }
      },
      {
        $limit: 15
      }
    ]);

    return res.status(200).json(keywords);
  } catch (error) {
    next(error);
  }
};

// 5. Most Viewed Products (ADMIN/SUPER_ADMIN)
export const getMostViewedProducts = async (req, res, next) => {
  try {
    const views = await UserActivity.aggregate([
      {
        $match: {
          action: 'PRODUCT_VIEW',
          productId: { $ne: null }
        }
      },
      {
        $group: {
          _id: '$productId',
          totalViews: { $sum: 1 }
        }
      },
      {
        $lookup: {
          from: 'products',
          localField: '_id',
          foreignField: '_id',
          as: 'product'
        }
      },
      {
        $unwind: '$product'
      },
      {
        $project: {
          _id: 1,
          totalViews: 1,
          productName: '$product.name',
          productSKU: '$product.SKU',
          productPrice: '$product.sellingPrice'
        }
      },
      {
        $sort: { totalViews: -1 }
      },
      {
        $limit: 10
      }
    ]);

    return res.status(200).json(views);
  } catch (error) {
    next(error);
  }
};

// 6. Top Add To Cart Products (ADMIN/SUPER_ADMIN)
export const getTopCartProducts = async (req, res, next) => {
  try {
    const topCarts = await UserActivity.aggregate([
      {
        $match: {
          action: 'ADD_TO_CART',
          productId: { $ne: null }
        }
      },
      {
        $group: {
          _id: '$productId',
          totalAddToCartCount: { $sum: 1 }
        }
      },
      {
        $lookup: {
          from: 'products',
          localField: '_id',
          foreignField: '_id',
          as: 'product'
        }
      },
      {
        $unwind: '$product'
      },
      {
        $project: {
          _id: 1,
          totalAddToCartCount: 1,
          productName: '$product.name',
          productSKU: '$product.SKU',
          productPrice: '$product.sellingPrice'
        }
      },
      {
        $sort: { totalAddToCartCount: -1 }
      },
      {
        $limit: 10
      }
    ]);

    return res.status(200).json(topCarts);
  } catch (error) {
    next(error);
  }
};

// 7. Top Wishlist Products (ADMIN/SUPER_ADMIN)
export const getTopWishlistProducts = async (req, res, next) => {
  try {
    const topWishlist = await UserActivity.aggregate([
      {
        $match: {
          action: 'ADD_TO_WISHLIST',
          productId: { $ne: null }
        }
      },
      {
        $group: {
          _id: '$productId',
          totalWishlistCount: { $sum: 1 }
        }
      },
      {
        $lookup: {
          from: 'products',
          localField: '_id',
          foreignField: '_id',
          as: 'product'
        }
      },
      {
        $unwind: '$product'
      },
      {
        $project: {
          _id: 1,
          totalWishlistCount: 1,
          productName: '$product.name',
          productSKU: '$product.SKU',
          productPrice: '$product.sellingPrice'
        }
      },
      {
        $sort: { totalWishlistCount: -1 }
      },
      {
        $limit: 10
      }
    ]);

    return res.status(200).json(topWishlist);
  } catch (error) {
    next(error);
  }
};


// 8. Login Analytics (ADMIN/SUPER_ADMIN)
export const getLoginAnalytics = async (req, res, next) => {
  try {
    const logins = await UserActivity.aggregate([
      {
        $match: {
          action: 'LOGIN',
          userId: { $ne: null }
        }
      },
      {
        $group: {
          _id: '$userId',
          totalLoginCount: { $sum: 1 },
          lastLoginDate: { $max: '$createdAt' }
        }
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'user'
        }
      },
      {
        $unwind: '$user'
      },
      {
        $project: {
          _id: 1,
          totalLoginCount: 1,
          lastLoginDate: 1,
          userName: '$user.full_name',
          companyName: '$user.company_name',
          userEmail: '$user.email'
        }
      },
      {
        $sort: { totalLoginCount: -1 }
      }
    ]);

    return res.status(200).json(logins);
  } catch (error) {
    next(error);
  }
};

// 9. Dashboard Analytics Summary Cards (ADMIN/SUPER_ADMIN)
export const getDashboardAnalytics = async (req, res, next) => {
  try {
    const [
      totalUsers,
      totalLogins,
      totalSearches,
      totalViews,
      totalCartActions,
      totalWishlistActions,
      totalOrders
    ] = await Promise.all([
      User.countDocuments({ isDeleted: { $ne: true } }),
      UserActivity.countDocuments({ action: 'LOGIN' }),
      UserActivity.countDocuments({ action: 'SEARCH' }),
      UserActivity.countDocuments({ action: 'PRODUCT_VIEW' }),
      UserActivity.countDocuments({ action: 'ADD_TO_CART' }),
      UserActivity.countDocuments({ action: 'ADD_TO_WISHLIST' }),
      UserActivity.countDocuments({ action: 'ORDER_PLACED' })
    ]);

    return res.status(200).json({
      totalUsers,
      totalLogins,
      totalSearches,
      totalViews,
      totalCartActions,
      totalWishlistActions,
      totalOrders
    });
  } catch (error) {
    next(error);
  }
};

// 10. Export CSV Report (SUPER_ADMIN only)
export const exportActivityLogs = async (req, res, next) => {
  try {
    // Permission Safeguard
    if (req.admin.role !== 'SUPER_ADMIN') {
      return res.status(403).json({ message: 'Access denied. Only Super Administrators can export activity reports.' });
    }

    const { search, action, startDate, endDate } = req.query;
    let query = {};

    if (action && action !== 'All') query.action = action;
    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) {
        const start = new Date(startDate);
        start.setUTCHours(0, 0, 0, 0);
        query.createdAt.$gte = start;
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setUTCHours(23, 59, 59, 999);
        query.createdAt.$lte = end;
      }
    }

    if (search && search.trim()) {
      const searchRegex = new RegExp(search.trim(), 'i');
      const matchingUsers = await User.find({
        $or: [
          { full_name: searchRegex },
          { company_name: searchRegex }
        ]
      }).select('_id');
      const userIds = matchingUsers.map(u => u._id);
      
      const matchingProducts = await Product.find({ name: searchRegex }).select('_id');
      const productIds = matchingProducts.map(p => p._id);

      query.$or = [
        { orderId: searchRegex },
        { searchKeyword: searchRegex },
        { userId: { $in: userIds } },
        { productId: { $in: productIds } }
      ];
    }

    const logs = await UserActivity.find(query)
      .populate('userId', 'full_name company_name email')
      .populate('productId', 'name')
      .sort({ createdAt: -1 });

    // Build CSV String
    let csv = 'User Name,Company Name,Email,Action,Product Name,Order ID,Search Keyword,Device,Browser,IP Address,Timestamp\n';
    
    logs.forEach(log => {
      const userName = log.userId ? `"${log.userId.full_name.replace(/"/g, '""')}"` : 'Guest';
      const companyName = log.userId ? `"${log.userId.company_name.replace(/"/g, '""')}"` : 'N/A';
      const email = log.userId ? log.userId.email : '';
      const action = log.action;
      const productName = log.productId ? `"${log.productId.name.replace(/"/g, '""')}"` : '';
      const orderId = log.orderId || '';
      const keyword = log.searchKeyword ? `"${log.searchKeyword.replace(/"/g, '""')}"` : '';
      const device = log.deviceInfo || 'Desktop';
      const browser = log.browserInfo || 'Unknown';
      const ip = log.ipAddress || '';
      const timestamp = new Date(log.createdAt).toISOString();

      csv += `${userName},${companyName},${email},${action},${productName},${orderId},${keyword},${device},${browser},${ip},${timestamp}\n`;
    });

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="user_activity_report.csv"');
    return res.status(200).send(csv);
  } catch (error) {
    next(error);
  }
};

// 11. Get Active Carts for B2B Users with items, counts, device, browser, IP, and timestamp
export const getActiveCarts = async (req, res, next) => {
  try {
    const activeCarts = await Cart.aggregate([
      // A. Sort by updatedAt desc so the latest cart actions are processed first
      { $sort: { updatedAt: -1 } },
      
      // B. Lookup product details to get product name
      {
        $lookup: {
          from: 'products',
          localField: 'productId',
          foreignField: '_id',
          as: 'productInfo'
        }
      },
      {
        $unwind: {
          path: '$productInfo',
          preserveNullAndEmptyArrays: true
        }
      },

      // C. Group by userId to get all cart items of a user
      {
        $group: {
          _id: '$userId',
          items: {
            $push: {
              productId: '$productId',
              productName: { $ifNull: ['$productInfo.name', 'Unknown Product'] },
              quantity: '$quantity',
              sellingPrice: { $ifNull: ['$productInfo.sellingPrice', '$productInfo.price'] },
              isOfferOfWeek: '$isOfferOfWeek',
              offerPrice: '$offerPrice',
              updatedAt: '$updatedAt'
            }
          },
          lastActivity: { $first: '$updatedAt' },
          deviceInfo: { $first: '$deviceInfo' },
          browserInfo: { $first: '$browserInfo' },
          ipAddress: { $first: '$ipAddress' }
        }
      },

      // D. Lookup user details (full_name, email, mobile_number, country_code)
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'userDetails'
        }
      },
      {
        $unwind: '$userDetails'
      },

      // E. Project the final structure
      {
        $project: {
          _id: 1,
          userName: '$userDetails.full_name',
          contact: {
            email: '$userDetails.email',
            mobileNumber: '$userDetails.mobile_number',
            countryCode: '$userDetails.country_code'
          },
          lastActivity: 1,
          deviceInfo: 1,
          browserInfo: 1,
          ipAddress: 1,
          items: 1
        }
      },

      // F. Sort by lastActivity desc (latest updated carts on top)
      { $sort: { lastActivity: -1 } }
    ]);

    // Redact restricted details for standard Admin users if role checks are required
    if (req.admin && req.admin.role !== 'SUPER_ADMIN') {
      activeCarts.forEach(cart => {
        cart.ipAddress = '[RESTRICTED]';
        cart.deviceInfo = '[RESTRICTED]';
        cart.browserInfo = '[RESTRICTED]';
      });
    }

    return res.status(200).json({
      success: true,
      count: activeCarts.length,
      activeCarts
    });
  } catch (error) {
    next(error);
  }
};

