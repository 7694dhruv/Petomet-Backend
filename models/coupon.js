import mongoose from 'mongoose';

const couponSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: [true, 'Coupon code is required.'],
      unique: true,
      uppercase: true,
      trim: true
    },
    discountType: {
      type: String,
      required: [true, 'Discount type is required.'],
      enum: ['Percentage', 'Flat'],
      default: 'Percentage'
    },
    discountValue: {
      type: Number,
      required: [true, 'Discount value is required.'],
      min: [0, 'Discount value cannot be negative.']
    },
    minCartAmount: {
      type: Number,
      default: 0,
      min: [0, 'Minimum cart amount cannot be negative.']
    },
    maxDiscountAmount: {
      type: Number,
      default: null,
      min: [0, 'Max discount amount cannot be negative.']
    },
    startDate: {
      type: Date,
      default: null
    },
    endDate: {
      type: Date,
      default: null
    },
    isActive: {
      type: Boolean,
      default: true
    },
    isDeleted: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true
  }
);

const Coupon = mongoose.models.Coupon || mongoose.model('Coupon', couponSchema);
export default Coupon;
