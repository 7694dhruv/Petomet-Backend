import Review from '../models/Review.js';
import Product from '../models/Product.js';

const sendResponse = (res, statusCode, success, message, data = {}) => {
  return res.status(statusCode).json({
    success,
    message,
    ...data
  });
};

export const createReview = async (req, res, next) => {
  try {
    const { productId, rating, comment } = req.body;
    const userId = req.user._id; // set by protect middleware

    if (!productId || !rating || !comment) {
      return sendResponse(res, 400, false, 'Product ID, rating, and comment are required.');
    }

    const product = await Product.findOne({ _id: productId, isDeleted: false });
    if (!product) {
      return sendResponse(res, 404, false, 'Product not found.');
    }

    const review = await Review.create({
      productId,
      userId,
      rating: parseInt(rating),
      comment: comment.trim()
    });

    // Recalculate product rating average and count
    const reviews = await Review.find({ productId, status: 'Approved' });
    if (reviews.length > 0) {
      const avg = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
      product.rating = Math.round(avg * 10) / 10;
      product.numberOfReviews = reviews.length;
    } else {
      product.rating = 5;
      product.numberOfReviews = 0;
    }
    await product.save();

    return sendResponse(res, 201, true, 'Review submitted successfully.', { review });
  } catch (error) {
    next(error);
  }
};

export const getProductReviews = async (req, res, next) => {
  try {
    const { productId } = req.params;
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.max(1, parseInt(req.query.limit) || 10);
    const skip = (page - 1) * limit;

    const query = { productId, status: 'Approved' };
    const total = await Review.countDocuments(query);
    const reviews = await Review.find(query)
      .populate('userId', 'full_name company_name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    // Calculate rating metrics
    const allReviews = await Review.find({ productId, status: 'Approved' });
    const ratingDistribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    allReviews.forEach(r => {
      if (ratingDistribution[r.rating] !== undefined) {
        ratingDistribution[r.rating]++;
      }
    });

    const averageRating = allReviews.length > 0 
      ? Math.round((allReviews.reduce((sum, r) => sum + r.rating, 0) / allReviews.length) * 10) / 10 
      : 5;

    return sendResponse(res, 200, true, 'Reviews fetched successfully.', {
      reviews,
      total,
      pages: Math.ceil(total / limit),
      currentPage: page,
      averageRating,
      totalReviews: allReviews.length,
      ratingDistribution
    });
  } catch (error) {
    next(error);
  }
};

export const updateReview = async (req, res, next) => {
  try {
    const { rating, comment, status } = req.body;
    const review = await Review.findById(req.params.id);
    if (!review) {
      return sendResponse(res, 404, false, 'Review not found.');
    }

    // Authorization check
    if (req.user && review.userId.toString() !== req.user._id.toString()) {
      return sendResponse(res, 403, false, 'Unauthorized to edit this review.');
    }

    if (rating) review.rating = parseInt(rating);
    if (comment) review.comment = comment.trim();
    if (status) review.status = status; // only admins can change status

    await review.save();

    // Recalculate average
    const product = await Product.findById(review.productId);
    if (product) {
      const reviews = await Review.find({ productId: review.productId, status: 'Approved' });
      if (reviews.length > 0) {
        const avg = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
        product.rating = Math.round(avg * 10) / 10;
        product.numberOfReviews = reviews.length;
      } else {
        product.rating = 5;
        product.numberOfReviews = 0;
      }
      await product.save();
    }

    return sendResponse(res, 200, true, 'Review updated successfully.', { review });
  } catch (error) {
    next(error);
  }
};

export const deleteReview = async (req, res, next) => {
  try {
    const review = await Review.findById(req.params.id);
    if (!review) {
      return sendResponse(res, 404, false, 'Review not found.');
    }

    // Authorization check
    if (req.user && review.userId.toString() !== req.user._id.toString()) {
      return sendResponse(res, 403, false, 'Unauthorized to delete this review.');
    }

    await Review.findByIdAndDelete(req.params.id);

    // Recalculate average
    const product = await Product.findById(review.productId);
    if (product) {
      const reviews = await Review.find({ productId: review.productId, status: 'Approved' });
      if (reviews.length > 0) {
        const avg = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
        product.rating = Math.round(avg * 10) / 10;
        product.numberOfReviews = reviews.length;
      } else {
        product.rating = 5;
        product.numberOfReviews = 0;
      }
      await product.save();
    }

    return sendResponse(res, 200, true, 'Review deleted successfully.');
  } catch (error) {
    next(error);
  }
};

export const adminDeleteReview = async (req, res, next) => {
  try {
    const review = await Review.findById(req.params.id);
    if (!review) {
      return sendResponse(res, 404, false, 'Review not found.');
    }

    await Review.findByIdAndDelete(req.params.id);

    // Recalculate average
    const product = await Product.findById(review.productId);
    if (product) {
      const reviews = await Review.find({ productId: review.productId, status: 'Approved' });
      if (reviews.length > 0) {
        const avg = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
        product.rating = Math.round(avg * 10) / 10;
        product.numberOfReviews = reviews.length;
      } else {
        product.rating = 5;
        product.numberOfReviews = 0;
      }
      await product.save();
    }

    return sendResponse(res, 200, true, 'Review deleted by administrator successfully.');
  } catch (error) {
    next(error);
  }
};

export const getReviewAnalytics = async (req, res, next) => {
  try {
    const totalReviews = await Review.countDocuments();
    const pendingReviews = await Review.countDocuments({ status: 'Pending' });
    const approvedReviews = await Review.countDocuments({ status: 'Approved' });
    
    const ratingStats = await Review.aggregate([
      { $match: { status: 'Approved' } },
      { $group: { _id: '$rating', count: { $sum: 1 } } }
    ]);

    return sendResponse(res, 200, true, 'Review analytics fetched.', {
      totalReviews,
      pendingReviews,
      approvedReviews,
      ratingStats
    });
  } catch (error) {
    next(error);
  }
};
