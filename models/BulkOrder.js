import mongoose from 'mongoose';

const noteSchema = new mongoose.Schema(
  {
    text: {
      type: String,
      required: true
    },
    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
      required: true
    },
    adminName: {
      type: String,
      required: true
    }
  },
  {
    timestamps: true
  }
);

const bulkOrderSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: [true, 'Product reference is required.']
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    fullName: {
      type: String,
      required: [true, 'Full name is required.'],
      trim: true
    },
    companyName: {
      type: String,
      required: [true, 'Company name is required.'],
      trim: true
    },
    email: {
      type: String,
      required: [true, 'Email address is required.'],
      trim: true,
      lowercase: true
    },
    mobileNumber: {
      type: String,
      required: [true, 'Mobile number is required.'],
      trim: true
    },
    quantity: {
      type: Number,
      required: [true, 'Quantity is required.'],
      min: [1, 'Quantity must be at least 1.']
    },
    deliveryLocation: {
      type: String,
      required: [true, 'Delivery location is required.'],
      trim: true
    },
    gstNumber: {
      type: String,
      trim: true,
      default: ''
    },
    expectedDeliveryDate: {
      type: Date,
      default: null
    },
    additionalRequirements: {
      type: String,
      trim: true,
      default: ''
    },
    status: {
      type: String,
      enum: ['Pending', 'Contacted', 'Quoted', 'Approved', 'Rejected', 'Completed'],
      default: 'Pending'
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
      default: null
    },
    notes: [noteSchema],
    isDeleted: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true
  }
);

const BulkOrder = mongoose.models.BulkOrder || mongoose.model('BulkOrder', bulkOrderSchema);
export default BulkOrder;
