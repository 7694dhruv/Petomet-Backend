import Wishlist from '../models/Wishlist.js';
import UserActivity from '../models/UserActivity.js';
import Product from '../models/Product.js';

// User Agent parser helper for logging device/browser
const parseUAString = (ua) => {
  if (!ua) return { browser: 'Unknown', device: 'Desktop' };
  
  let browser = 'Unknown';
  let device = 'Desktop';

  if (ua.includes('Firefox')) browser = 'Firefox';
  else if (ua.includes('Chrome') && !ua.includes('Chromium') && !ua.includes('Edg')) browser = 'Chrome';
  else if (ua.includes('Safari') && !ua.includes('Chrome') && !ua.includes('Edg')) browser = 'Safari';
  else if (ua.includes('Edg')) browser = 'Edge';
  else if (ua.includes('MSIE') || ua.includes('Trident')) browser = 'Internet Explorer';
  else if (ua.includes('Opera') || ua.includes('OPR')) browser = 'Opera';

  if (ua.includes('Mobi') || ua.includes('Android') || ua.includes('iPhone')) {
    device = 'Mobile';
    if (ua.includes('iPad') || ua.includes('Tablet')) {
      device = 'Tablet';
    }
  }

  return { browser, device };
};

/**
 * Log activity for wishlist actions.
 */
const logActivity = async (userId, productId, action, req) => {
  try {
    const userAgent = req ? (req.headers['user-agent'] || '') : '';
    const ipAddress = req ? (req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '') : '';
    
    const parsed = parseUAString(userAgent);

    await UserActivity.create({
      userId,
      productId: productId || null,
      action,
      deviceInfo: parsed.device,
      browserInfo: parsed.browser,
      userAgent,
      ipAddress
    });
  } catch (error) {
    console.error(`Wishlist Activity Logging failed: ${error.message}`);
  }
};

/**
 * Add Product to Wishlist.
 */
export const addToWishlist = async (userId, productId, req) => {
  const wishlistEntry = await Wishlist.create({ userId, productId });

  // Log activity
  await logActivity(userId, productId, 'ADD_TO_WISHLIST', req);

  // Return populated entry
  const populated = await Wishlist.findById(wishlistEntry._id)
    .populate({
      path: 'userId',
      select: 'full_name'
    })
    .populate({
      path: 'productId',
      select: 'name SKU price discountPercentage gstPercentage sellingPrice stock featuredImage status category subcategory',
      populate: [
        { path: 'category', select: 'name' },
        { path: 'subcategory', select: 'name' }
      ]
    });

  return populated;
};

/**
 * Get User Wishlist with Pagination and Sorting.
 */
export const getWishlist = async (userId, queryOptions = {}) => {
  const { page = 1, limit = 10, sortBy = 'newest' } = queryOptions;

  const pageNum = Math.max(1, parseInt(page));
  const limitNum = Math.max(1, parseInt(limit));
  const skip = (pageNum - 1) * limitNum;

  // Default: newest added first
  let sortOption = { createdAt: -1 };
  if (sortBy === 'oldest') {
    sortOption = { createdAt: 1 };
  }

  const query = { userId };

  const totalCount = await Wishlist.countDocuments(query);
  const items = await Wishlist.find(query)
    .populate({
      path: 'userId',
      select: 'full_name'
    })
    .populate({
      path: 'productId',
      select: 'name SKU price discountPercentage gstPercentage sellingPrice stock featuredImage status category subcategory',
      populate: [
        { path: 'category', select: 'name slug' },
        { path: 'subcategory', select: 'name slug' }
      ]
    })
    .sort(sortOption)
    .skip(skip)
    .limit(limitNum);

  const totalPages = Math.ceil(totalCount / limitNum);

  return {
    wishlist: items,
    total: totalCount,
    pages: totalPages,
    currentPage: pageNum
  };
};

/**
 * Remove Product from Wishlist.
 */
export const removeFromWishlist = async (userId, productId, req) => {
  const deleted = await Wishlist.findOneAndDelete({ userId, productId });
  
  if (deleted) {
    // Log activity
    await logActivity(userId, productId, 'REMOVE_FROM_WISHLIST', req);
  }

  return deleted;
};

/**
 * Clear User Wishlist.
 */
export const clearWishlist = async (userId, req) => {
  // Find all items first to log activity for them if required, or log a generic activity
  const items = await Wishlist.find({ userId });
  
  const result = await Wishlist.deleteMany({ userId });

  if (result.deletedCount > 0) {
    // Log a single generic activity or log each
    for (const item of items) {
      await logActivity(userId, item.productId, 'REMOVE_FROM_WISHLIST', req);
    }
  }

  return result;
};
