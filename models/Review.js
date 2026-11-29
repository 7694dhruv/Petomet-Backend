import mongoose from 'mongoose';

const reviewSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: [true, 'Product reference is required.']
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User reference is required.']
    },
    rating: {
      type: Number,
      required: [true, 'Rating value is required.'],
      min: [1, 'Rating must be at least 1 star.'],
      max: [5, 'Rating cannot exceed 5 stars.']
    },
    comment: {
      type: String,
      required: [true, 'Review comment is required.'],
      trim: true
    },
    status: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected'],
      default: 'Approved'
    }
  },
  {
    timestamps: true
  }
);

const Review = mongoose.models.Review || mongoose.model('Review', reviewSchema);
export default Review;
