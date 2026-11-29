import mongoose from 'mongoose';

const campaignSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Campaign title is required.'],
      default: 'Deals of the week!',
      trim: true
    },
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: [true, 'Campaign product is required.']
    },
    discountPercentage: {
      type: Number,
      default: 0
    },
    originalPrice: {
      type: Number,
      required: [true, 'Original price is required.']
    },
    dealPrice: {
      type: Number,
      required: [true, 'Deal promo price is required.']
    },
    endDate: {
      type: Date,
      required: [true, 'Campaign expiration end date is required.']
    },
    totalStock: {
      type: Number,
      default: 100
    },
    availableStock: {
      type: Number,
      default: 100
    },
    status: {
      type: String,
      enum: ['Active', 'Inactive'],
      default: 'Active'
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

const Campaign = mongoose.models.Campaign || mongoose.model('Campaign', campaignSchema);
export default Campaign;
