import mongoose from 'mongoose';

const orderSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User reference is required.']
    },
    orderNumber: {
      type: String,
      unique: true,
      required: true
    },
    invoiceNumber: {
      type: String,
      unique: true,
      required: true
    },
    items: [
      {
        productId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Product',
          required: [true, 'Product reference is required.']
        },
        quantity: {
          type: Number,
          required: [true, 'Quantity is required.'],
          min: [1, 'Quantity must be at least 1.']
        },
        price: {
          type: Number,
          required: [true, 'Item purchase price is required.']
        },
        gst: {
          type: Number,
          default: 0
        },
        originalPrice: {
          type: Number,
          default: 0
        },
        savings: {
          type: Number,
          default: 0
        },
        appliedTier: {
          minimumQuantity: Number,
          discountType: String,
          discountValue: Number,
          finalPrice: Number
        },
        isOfferOfWeek: {
          type: Boolean,
          default: false
        },
        offerPriceUsed: {
          type: Boolean,
          default: false
        },
        offerPrice: {
          type: Number
        }
      }
    ],
    subtotal: {
      type: Number,
      required: true
    },
    gstTotal: {
      type: Number,
      required: true
    },
    totalBulkDiscount: {
      type: Number,
      default: 0
    },
    shippingType: {
      type: String,
      default: 'fixed'
    },
    shippingCharge: {
      type: Number,
      default: 0
    },
    shippingGST: {
      type: Number,
      default: 0
    },
    totalShipping: {
      type: Number,
      default: 0
    },
    estimatedDelivery: {
      type: String,
      default: ''
    },
    shippingLabel: {
      type: String,
      default: 'Shipping'
    },
    couponCode: {
      type: String,
      default: ''
    },
    discount: {
      type: Number,
      default: 0
    },
    grandTotal: {
      type: Number,
      required: true
    },
    shippingDetails: {
      fullName: { type: String, required: true },
      companyName: { type: String, required: true },
      email: { type: String, required: true },
      mobileNumber: { type: String, required: true },
      gstNumber: { type: String, default: '' },
      country: { type: String, required: true },
      state: { type: String, required: true },
      city: { type: String, required: true },
      pincode: { type: String, required: true },
      fullAddress: { type: String, required: true }
    },
    invoiceSnapshot: [
      {
        name: { type: String, required: true },
        sku: { type: String, required: true },
        quantity: { type: Number, required: true },
        price: { type: Number, required: true },
        gst: { type: Number, default: 0 },
        lineTotal: { type: Number, required: true },
        originalPrice: { type: Number, default: 0 },
        savings: { type: Number, default: 0 },
        appliedTier: {
          minimumQuantity: Number,
          discountType: String,
          discountValue: Number,
          finalPrice: Number
        },
        isOfferOfWeek: {
          type: Boolean,
          default: false
        },
        offerPriceUsed: {
          type: Boolean,
          default: false
        },
        offerPrice: {
          type: Number
        }
      }
    ],
    paymentStatus: {
      type: String,
      enum: ['Pending', 'Paid', 'Failed'],
      default: 'Pending'
    },
    orderStatus: {
      type: String,
      enum: ['Pending', 'Confirmed', 'Processing', 'Packed', 'Shipped', 'Delivered', 'Cancelled'],
      default: 'Pending'
    },
    paymentMethod: {
      type: String,
      enum: ['COD', 'Card', 'UPI'],
      default: 'COD'
    },
    actualPricePaid: {
      type: Number
    },
    offerPrice: {
      type: Number
    }
  },
  {
    timestamps: true
  }
);

const Order = mongoose.models.Order || mongoose.model('Order', orderSchema);
export default Order;
