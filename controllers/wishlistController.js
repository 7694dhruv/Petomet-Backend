import * as wishlistService from '../services/wishlistService.js';
import { validateAddToWishlist, isValidObjectId } from '../validation/wishlistValidation.js';
import Wishlist from '../models/Wishlist.js';

/**
 * Helper for standardized API responses.
 */
const sendResponse = (res, statusCode, success, message, data = {}) => {
  return res.status(statusCode).json({
    success,
    message,
    ...data
  });
};

/**
 * Add Product to Wishlist.
 * POST /api/wishlist
 */
export const addToWishlist = async (req, res, next) => {
  try {
    const { productId } = req.body;
    const userId = req.user._id;

    if (!productId) {
      return sendResponse(res, 400, false, 'Product ID is required.');
    }

    // Run validation layer checks (syntax, existence, duplicate check)
    const validation = await validateAddToWishlist(userId, productId);
    if (!validation.isValid) {
      // Handle duplicates gracefully as per feature requirement
      if (validation.message.includes('already in your wishlist')) {
        return sendResponse(res, 200, true, 'Product is already in your wishlist.', {
          alreadyInWishlist: true
        });
      }
      return sendResponse(res, 400, false, validation.message);
    }

    const newItem = await wishlistService.addToWishlist(userId, productId, req);
    const count = await Wishlist.countDocuments({ userId });

    return sendResponse(res, 201, true, 'Product added to wishlist successfully.', {
      wishlistItem: newItem,
      wishlistCount: count
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get User Wishlist.
 * GET /api/wishlist
 */
export const getWishlist = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { page = 1, limit = 10, sortBy = 'newest' } = req.query;

    const result = await wishlistService.getWishlist(userId, { page, limit, sortBy });
    
    return sendResponse(res, 200, true, 'Wishlist fetched successfully.', {
      wishlist: result.wishlist,
      total: result.total,
      pages: result.pages,
      currentPage: result.currentPage,
      wishlistCount: result.total // Return total count as required
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Remove Product from Wishlist.
 * DELETE /api/wishlist/:productId
 */
export const removeFromWishlist = async (req, res, next) => {
  try {
    const { productId } = req.params;
    const userId = req.user._id;

    if (!productId || !isValidObjectId(productId)) {
      return sendResponse(res, 400, false, 'Invalid product ID.');
    }

    const deleted = await wishlistService.removeFromWishlist(userId, productId, req);
    
    if (!deleted) {
      return sendResponse(res, 404, false, 'Product not found in your wishlist.');
    }

    const count = await Wishlist.countDocuments({ userId });

    return sendResponse(res, 200, true, 'Product removed from wishlist successfully.', {
      wishlistCount: count
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Clear Entire Wishlist.
 * DELETE /api/wishlist
 */
export const clearWishlist = async (req, res, next) => {
  try {
    const userId = req.user._id;

    await wishlistService.clearWishlist(userId, req);

    return sendResponse(res, 200, true, 'Wishlist cleared successfully.', {
      wishlistCount: 0
    });
  } catch (error) {
    next(error);
  }
};
