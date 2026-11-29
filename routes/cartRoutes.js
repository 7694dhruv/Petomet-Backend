import express from 'express';
import {
  getCart,
  addToCart,
  updateCartItem,
  deleteCartItem,
  clearCart
} from '../controllers/cartController.js';
import { protectUser } from '../middleware/auth.js';

const router = express.Router();

// All cart routes require user login
router.use(protectUser);

router.route('/')
  .get(getCart)
  .post(addToCart)
  .delete(clearCart);

router.route('/:productId')
  .put(updateCartItem)
  .delete(deleteCartItem);

export default router;
