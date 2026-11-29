import express from 'express';
import {
  createAddress,
  getMyAddresses,
  updateAddress,
  deleteAddress
} from '../controllers/addressController.js';
import { protectUser } from '../middleware/auth.js';

const router = express.Router();

router.use(protectUser);

router.route('/')
  .post(createAddress)
  .get(getMyAddresses);

router.route('/:id')
  .put(updateAddress)
  .delete(deleteAddress);

export default router;
