import mongoose from 'mongoose';

const shippingSettingsSchema = new mongoose.Schema(
  {
    shippingEnabled: {
      type: Boolean,
      default: false
    },
    shippingType: {
      type: String,
      enum: ['fixed', 'percentage'],
      default: 'fixed'
    },
    shippingCharge: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Shipping charge cannot be negative.']
    },
    freeShippingEnabled: {
      type: Boolean,
      default: false
    },
    freeShippingMinimum: {
      type: Number,
      default: 0,
      min: [0, 'Free shipping minimum order value cannot be negative.']
    },
    maxShippingCharge: {
      type: Number,
      default: 0,
      min: [0, 'Maximum shipping charge cannot be negative.']
    },
    applyGSTOnShipping: {
      type: Boolean,
      default: false
    },
    shippingGSTRate: {
      type: Number,
      enum: [0, 5, 12, 18, 28],
      default: 0
    },
    shippingLabel: {
      type: String,
      default: 'Shipping'
    },
    estimatedDelivery: {
      type: String,
      default: ''
    },
    status: {
      type: String,
      enum: ['Active', 'Inactive', 'Draft'],
      default: 'Active'
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin'
    }
  },
  {
    timestamps: true
  }
);

// Ensure percentage shipping is valid
shippingSettingsSchema.pre('save', function (next) {
  if (this.shippingType === 'percentage' && this.shippingCharge > 100) {
    return next(new Error('Shipping charge percentage cannot exceed 100%.'));
  }
  next();
});

const ShippingSettings = mongoose.models.ShippingSettings || mongoose.model('ShippingSettings', shippingSettingsSchema);
export default ShippingSettings;
