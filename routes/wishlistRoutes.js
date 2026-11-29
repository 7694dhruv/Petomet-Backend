import express from 'express';
import {
  addToWishlist,
  getWishlist,
  removeFromWishlist,
  clearWishlist
} from '../controllers/wishlistController.js';
import { protectUser } from '../middleware/auth.js';

const router = express.Router();

// All wishlist routes require B2B user authentication
router.use(protectUser);

router.route('/')
  .post(addToWishlist)
  .get(getWishlist)
  .delete(clearWishlist);

router.route('/:productId')
  .delete(removeFromWishlist);

export default router;
