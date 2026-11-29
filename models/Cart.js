import mongoose from 'mongoose';

const cartSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required.']
    },
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: [true, 'Product ID is required.']
    },
    quantity: {
      type: Number,
      required: true,
      default: 1,
      min: [1, 'Quantity cannot be less than 1.']
    },
    isOfferOfWeek: {
      type: Boolean,
      default: false
    },
    offerPrice: {
      type: Number,
      default: null
    },
    deviceInfo: {
      type: String,
      default: 'Desktop'
    },
    browserInfo: {
      type: String,
      default: 'Unknown'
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

// Performance optimization indexes
cartSchema.index({ userId: 1 });
cartSchema.index({ userId: 1, productId: 1, isOfferOfWeek: 1 }, { unique: true });

const Cart = mongoose.models.Cart || mongoose.model('Cart', cartSchema);
export default Cart;

