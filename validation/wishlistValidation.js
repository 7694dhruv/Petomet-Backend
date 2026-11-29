import mongoose from 'mongoose';
import Product from '../models/Product.js';
import Wishlist from '../models/Wishlist.js';

/**
 * Validates whether a string is a valid MongoDB ObjectId.
 */
export const isValidObjectId = (id) => {
  return mongoose.Types.ObjectId.isValid(id);
};

/**
 * Validates wishlist addition requirements.
 * Returns an object with { isValid: boolean, message: string, product: object }
 */
export const validateAddToWishlist = async (userId, productId) => {
  // 1. Validate ObjectId formats
  if (!isValidObjectId(productId)) {
    return { isValid: false, message: 'Invalid product ID format.' };
  }

  if (!isValidObjectId(userId)) {
    return { isValid: false, message: 'Invalid user ID format.' };
  }

  // 2. Validate product exists in DB and is active/not deleted
  const product = await Product.findOne({ _id: productId, isDeleted: false });
  if (!product) {
    return { isValid: false, message: 'Product not found or has been removed.' };
  }

  // 3. Prevent duplicates: check if already in wishlist
  const existingEntry = await Wishlist.findOne({ userId, productId });
  if (existingEntry) {
    return { isValid: false, message: 'Product is already in your wishlist.' };
  }

  return { isValid: true, message: 'Validation successful.', product };
};
