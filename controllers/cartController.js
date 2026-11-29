import Cart from '../models/Cart.js';
import UserActivity from '../models/UserActivity.js';
import { parseUAString } from './userActivityController.js';

// Helper for standardized API responses
const sendResponse = (res, statusCode, success, message, data = {}) => {
  return res.status(statusCode).json({
    success,
    message,
    ...data
  });
};

/**
 * Get User Cart.
 * GET /api/cart
 */
export const getCart = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const cart = await Cart.find({ userId })
      .populate({
        path: 'userId',
        select: 'full_name'
      })
      .populate({
        path: 'productId',
        populate: [
          { path: 'category', select: 'name slug' },
          { path: 'subcategory', select: 'name slug' }
        ]
      });

    return sendResponse(res, 200, true, 'Cart fetched successfully.', { cart });
  } catch (error) {
    next(error);
  }
};

/**
 * Add Product to Cart.
 * POST /api/cart
 */
export const addToCart = async (req, res, next) => {
  try {
    const { productId, quantity = 1, isOfferOfWeek = false, offerPrice = null } = req.body;
    const userId = req.user._id;

    if (!productId) {
      return sendResponse(res, 400, false, 'Product ID is required.');
    }

    // 1. Get browser, device and IP details
    const parsed = parseUAString(req.headers['user-agent'] || '');
    const ip = req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';

    let cartItem = await Cart.findOne({ userId, productId, isOfferOfWeek });
    if (cartItem) {
      cartItem.quantity += parseInt(quantity);
      // Update tracking metadata
      cartItem.deviceInfo = parsed.device;
      cartItem.browserInfo = parsed.browser;
      cartItem.ipAddress = ip;
      
      if (isOfferOfWeek && offerPrice !== null) {
        cartItem.offerPrice = offerPrice;
      }
      await cartItem.save();
    } else {
      // Save tracking metadata on new document
      cartItem = await Cart.create({
        userId,
        productId,
        quantity: parseInt(quantity),
        isOfferOfWeek,
        offerPrice: isOfferOfWeek ? offerPrice : null,
        deviceInfo: parsed.device,
        browserInfo: parsed.browser,
        ipAddress: ip
      });
    }

    // Return populated list
    const cart = await Cart.find({ userId })
      .populate({
        path: 'userId',
        select: 'full_name'
      })
      .populate({
        path: 'productId',
        populate: [
          { path: 'category', select: 'name slug' },
          { path: 'subcategory', select: 'name slug' }
        ]
      });

    return sendResponse(res, 200, true, 'Product added to cart successfully.', {
      cartItem,
      cart
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Update Cart Item Quantity.
 * PUT /api/cart/:productId
 */
export const updateCartItem = async (req, res, next) => {
  try {
    const { productId } = req.params;
    const { quantity, isOfferOfWeek = false } = req.body;
    const userId = req.user._id;

    if (quantity === undefined || isNaN(quantity)) {
      return sendResponse(res, 400, false, 'Valid quantity is required.');
    }

    if (parseInt(quantity) <= 0) {
      await Cart.findOneAndDelete({ userId, productId, isOfferOfWeek });

      // Log activity
      try {
        const parsed = parseUAString(req.headers['user-agent'] || '');
        await UserActivity.create({
          userId,
          productId,
          action: 'REMOVE_FROM_CART',
          deviceInfo: parsed.device,
          browserInfo: parsed.browser,
          userAgent: req.headers['user-agent'] || '',
          ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress || ''
        });
      } catch (actErr) {
        console.error('Failed to log REMOVE_FROM_CART in updateCartItem:', actErr.message);
      }

      const cart = await Cart.find({ userId })
        .populate({
          path: 'userId',
          select: 'full_name'
        })
        .populate({
          path: 'productId',
          populate: [
            { path: 'category', select: 'name slug' },
            { path: 'subcategory', select: 'name slug' }
          ]
        });
      return sendResponse(res, 200, true, 'Product removed from cart.', { cart });
    }

    let cartItem = await Cart.findOne({ userId, productId, isOfferOfWeek });
    if (!cartItem) {
      return sendResponse(res, 404, false, 'Cart item not found.');
    }

     // 1. Get browser, device and IP details
    const parsed = parseUAString(req.headers['user-agent'] || '');
    const ip = req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
    cartItem.quantity = parseInt(quantity);
    // Update tracking metadata
    cartItem.deviceInfo = parsed.device;
    cartItem.browserInfo = parsed.browser;
    cartItem.ipAddress = ip;
    
    await cartItem.save();

    cartItem.quantity = parseInt(quantity);
    await cartItem.save();

    const cart = await Cart.find({ userId })
      .populate({
        path: 'userId',
        select: 'full_name'
      })
      .populate({
        path: 'productId',
        populate: [
          { path: 'category', select: 'name slug' },
          { path: 'subcategory', select: 'name slug' }
        ]
      });

    return sendResponse(res, 200, true, 'Cart item updated successfully.', {
      cartItem,
      cart
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Remove Product from Cart.
 * DELETE /api/cart/:productId
 */
export const deleteCartItem = async (req, res, next) => {
  try {
    const { productId } = req.params;
    const isOfferOfWeek = req.query.isOfferOfWeek === 'true' || req.query.isOfferOfWeek === true;
    const userId = req.user._id;

    const deleted = await Cart.findOneAndDelete({ userId, productId, isOfferOfWeek });
    if (!deleted) {
      return sendResponse(res, 404, false, 'Cart item not found.');
    }

    // Log activity
    try {
      const parsed = parseUAString(req.headers['user-agent'] || '');
      await UserActivity.create({
        userId,
        productId,
        action: 'REMOVE_FROM_CART',
        deviceInfo: parsed.device,
        browserInfo: parsed.browser,
        userAgent: req.headers['user-agent'] || '',
        ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress || ''
      });
    } catch (actErr) {
      console.error('Failed to log REMOVE_FROM_CART in deleteCartItem:', actErr.message);
    }

    const cart = await Cart.find({ userId })
      .populate({
        path: 'userId',
        select: 'full_name'
      })
      .populate({
        path: 'productId',
        populate: [
          { path: 'category', select: 'name slug' },
          { path: 'subcategory', select: 'name slug' }
        ]
      });

    return sendResponse(res, 200, true, 'Product removed from cart successfully.', { cart });
  } catch (error) {
    next(error);
  }
};

/**
 * Clear Entire Cart.
 * DELETE /api/cart
 */
export const clearCart = async (req, res, next) => {
  try {
    const userId = req.user._id;

    // Fetch items first to log removal for each
    const cartItems = await Cart.find({ userId });
    await Cart.deleteMany({ userId });

    // Log activity for each item
    try {
      const parsed = parseUAString(req.headers['user-agent'] || '');
      for (const item of cartItems) {
        await UserActivity.create({
          userId,
          productId: item.productId,
          action: 'REMOVE_FROM_CART',
          deviceInfo: parsed.device,
          browserInfo: parsed.browser,
          userAgent: req.headers['user-agent'] || '',
          ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress || ''
        });
      }
    } catch (actErr) {
      console.error('Failed to log REMOVE_FROM_CART in clearCart:', actErr.message);
    }

    return sendResponse(res, 200, true, 'Cart cleared successfully.', { cart: [] });
  } catch (error) {
    next(error);
  }
};
