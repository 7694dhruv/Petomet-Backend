import mongoose from 'mongoose';

const userActivitySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    action: {
      type: String,
      required: true,
      enum: [
        'LOGIN',
        'LOGOUT',
        'SEARCH',
        'PRODUCT_VIEW',
        'ADD_TO_CART',
        'REMOVE_FROM_CART',
        'ADD_TO_WISHLIST',
        'REMOVE_FROM_WISHLIST',
        'ORDER_PLACED',
        'ORDER_CANCELLED',
        'PROFILE_UPDATED',
        'PASSWORD_CHANGED'
      ]
    },
    searchKeyword: {
      type: String,
      default: null,
      trim: true
    },
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      default: null
    },
    orderId: {
      type: String,
      default: null,
      trim: true
    },
    deviceInfo: {
      type: String,
      default: 'Desktop'
    },
    browserInfo: {
      type: String,
      default: 'Unknown'
    },
    userAgent: {
      type: String,
      default: ''
    },
    ipAddress: {
      type: String,
      default: ''
    }
  },
  {
    timestamps: true
  }
);

// Indexes for performance optimization on aggregation queries
userActivitySchema.index({ userId: 1 });
userActivitySchema.index({ action: 1 });
userActivitySchema.index({ productId: 1 });
userActivitySchema.index({ createdAt: -1 });

const UserActivity = mongoose.model('UserActivity', userActivitySchema);
export default UserActivity;
