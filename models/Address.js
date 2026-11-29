import mongoose from 'mongoose';

const addressSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User reference is required.']
    },
    type: {
      type: String,
      enum: ['Office', 'Warehouse', 'Shipping', 'Billing'],
      default: 'Shipping'
    },
    address: {
      type: String,
      required: [true, 'Address content is required.'],
      trim: true
    },
    isDefault: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true
  }
);

const Address = mongoose.models.Address || mongoose.model('Address', addressSchema);
export default Address;
