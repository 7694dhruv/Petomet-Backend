import mongoose from 'mongoose';

const inventorySchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true
    },
    sku: {
      type: String,
      required: true
    },
    previousStock: {
      type: Number,
      required: true
    },
    currentStock: {
      type: Number,
      required: true
    },
    quantityChanged: {
      type: Number,
      required: true
    },
    movementType: {
      type: String,
      enum: [
        'STOCK_IN',
        'STOCK_OUT',
        'PRODUCT_CREATED',
        'PRODUCT_UPDATED',
        'ORDER_PLACED',
        'ORDER_CANCELLED',
        'MANUAL_ADJUSTMENT',
        'RETURN_RECEIVED',
        'DAMAGED_STOCK'
      ],
      required: true
    },
    reason: {
      type: String,
      default: ''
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

// Performance indexes
inventorySchema.index({ productId: 1 });
inventorySchema.index({ sku: 1 });
inventorySchema.index({ movementType: 1 });
inventorySchema.index({ createdAt: -1 });

const Inventory = mongoose.model('Inventory', inventorySchema);
export default Inventory;
