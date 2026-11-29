import express from 'express';
import {
  createBlog,
  getBlogs,
  getBlogById,
  updateBlog,
  deleteBlog
} from '../controllers/blogController.js';
import { protect, authorize } from '../middleware/auth.js';
import { blogUpload } from '../middleware/upload.js';

const router = express.Router();

router.route('/')
  .post(protect, authorize('SUPER_ADMIN'), blogUpload, createBlog)
  .get(getBlogs);

router.route('/:id')
  .get(getBlogById)
  .put(protect, authorize('ADMIN', 'SUPER_ADMIN'), blogUpload, updateBlog)
  .delete(protect, authorize('SUPER_ADMIN'), deleteBlog);

export default router;
