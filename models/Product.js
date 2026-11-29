import mongoose from 'mongoose';

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Product name is required.'],
      unique: true,
      trim: true
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    shortDescription: {
      type: String,
      trim: true,
      default: ''
    },
    fullDescription: {
      type: String,
      trim: true,
      default: ''
    },
    SKU: {
      type: String,
      required: [true, 'SKU is required.'],
      unique: true,
      trim: true,
      uppercase: true
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: [true, 'Category is required.']
    },
    subcategory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subcategory',
      required: [false, 'Subcategory is required.']
    },
    brand: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Brand',
      required: false
    },
    price: {
      type: Number,
      required: [true, 'Product Price (MRP) is required.'],
      min: [0, 'Product Price cannot be negative.']
    },
    discountPercentage: {
      type: Number,
      default: 0,
      min: [0, 'Discount percentage cannot be less than 0.'],
      max: [100, 'Discount percentage cannot exceed 100.']
    },
    discountedPrice: {
      type: Number,
      default: 0
    },
    gstPercentage: {
      type: Number,
      required: [true, 'GST percentage is required.'],
      enum: {
        values: [5, 12, 18],
        message: 'GST percentage must be one of: 5%, 12%, 18%.'
      }
    },
    sellingPrice: {
      type: Number,
      required: true,
      default: 0
    },
    stock: {
      type: Number,
      required: [true, 'Stock quantity is required.'],
      min: [0, 'Stock cannot be less than 0.'],
      max: [100000, 'Stock cannot exceed 100,000.'],
      default: 0
    },
    featuredImage: {
      type: String,
      default: ''
    },
    // featuredImageUrl: {
    //   type: String,
    //   trim: true,
    //   default: ''
    // },
    shippingWeight: {
      type: String,
      default: '',
      trim: true
    },
    itemDimensions: {
      type: String,
      default: 'N/A',
      trim: true
    },
    materialsUsed: {
      type: String,
      default: 'Industrial Grade Components',
      trim: true
    },
    warranty: {
      type: String,
      default: '',
      trim: true
    },
    delivery: {
      type: String,
      default: '',
      trim: true
    },
    returns: {
      type: String,
      default: '',
      trim: true
    },
    checkout: {
      type: String,
      default: '',
      trim: true
    },
    gallery: {
      type: [String],
      default: []
    },
    status: {
      type: String,
      enum: ['Active', 'Inactive', 'Out of Stock'],
      default: 'Active'
    },
    isFeatured: {
      type: Boolean,
      default: false
    },
    isBestSeller: {
      type: Boolean,
      default: false
    },
    isTrending: {
      type: Boolean,
      default: false
    },
    seoTitle: {
      type: String,
      trim: true,
      default: ''
    },
    seoDescription: {
      type: String,
      trim: true,
      default: ''
    },
    tags: {
      type: [String],
      default: []
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
      required: true
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
      required: true
    },
    rating: {
      type: Number,
      default: 4
    },
    numberOfReviews: {
      type: Number,
      default: 0
    },
    isBulkOrderAvailable: {
      type: Boolean,
      default: false
    },
    minimumBulkQuantity: {
      type: Number,
      default: 0
    },
    bulkPrice: {
      type: Number
    },
    contactSalesRequired: {
      type: Boolean,
      default: false
    },
    allowQuoteRequest: {
      type: Boolean,
      default: true
    },
    bulkOrderNote: {
      type: String
    },
    isQuantityPricingEnabled: {
      type: Boolean,
      default: false
    },
    quantityPricing: [
      {
        minimumQuantity: {
          type: Number,
          required: true
        },
        discountType: {
          type: String,
          enum: ['percentage', 'fixed'],
          required: true
        },
        discountValue: {
          type: Number,
          required: true
        },
        finalPrice: {
          type: Number,
          required: true
        }
      }
    ],
    isDeleted: {
      type: Boolean,
      default: false
    },
    deletedAt: {
      type: Date,
      default: null
    },
    deletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
      default: null
    }
  },
  {
    timestamps: true
  }
);

// Pre-validation pricing auto-calculation and fields sanitize logic
productSchema.pre('validate', function (next) {
  if (this.SKU) {
    this.SKU = this.SKU.trim().toUpperCase();
  }

  if (this.price !== undefined && this.gstPercentage !== undefined) {
    const discount = this.discountPercentage || 0;

    if (discount < 0 || discount > 100) {
      return next(new Error('Discount percentage must be between 0 and 100.'));
    }

    // Formula: Discounted Price = price - (price * discount / 100)
    const discountedPrice = this.price - (this.price * discount / 100);


    this.discountedPrice = Math.round(discountedPrice * 100) / 100; // we are using math.round 

    // Formula: Selling Price = Discounted Price + GST
    const rawSellingPrice =
      discountedPrice + (discountedPrice * this.gstPercentage / 100);

    this.sellingPrice = Math.round(rawSellingPrice * 100) / 100;

    if (this.sellingPrice < 0) {
      return next(new Error('Selling price cannot be negative.'));
    }
  }

  if (this.isQuantityPricingEnabled && this.quantityPricing && this.quantityPricing.length > 0) {
    // 1. Sort by minimumQuantity ascending
    this.quantityPricing.sort((a, b) => a.minimumQuantity - b.minimumQuantity);

    // 2. Validate uniqueness, discount constraints, and negative final prices
    const seenQtys = new Set();
    const basePrice = this.sellingPrice || 0;

    for (const tier of this.quantityPricing) {
      if (!tier.minimumQuantity || tier.minimumQuantity < 1) {
        return next(new Error('Minimum Quantity must be at least 1.'));
      }
      if (seenQtys.has(tier.minimumQuantity)) {
        return next(new Error(`Duplicate minimum quantity tier for Qty ${tier.minimumQuantity}.`));
      }
      seenQtys.add(tier.minimumQuantity);

      if (tier.discountType === 'percentage') {
        if (tier.discountValue < 0 || tier.discountValue > 100) {
          return next(new Error('Discount percentage must be between 0 and 100%.'));
        }
        tier.finalPrice = Math.round((basePrice - (basePrice * tier.discountValue / 100)) * 100) / 100;
      } else if (tier.discountType === 'fixed') {
        if (tier.discountValue < 0) {
          return next(new Error('Fixed discount price cannot be negative.'));
        }
        tier.finalPrice = Math.round(tier.discountValue * 100) / 100;
      } else {
        return next(new Error('Discount type must be percentage or fixed.'));
      }

      if (tier.finalPrice < 0) {
        return next(new Error('Final price cannot be negative.'));
      }
    }
  }
  next();
});

const Product = mongoose.model('Product', productSchema);
export default Product;
