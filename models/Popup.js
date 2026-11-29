import mongoose from 'mongoose';

const popupSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Popup title is required.'],
      trim: true
    },
    description: {
      type: String,
      required: [true, 'Popup description is required.'],
      trim: true
    },
    desktopImage: {
      type: String,
      required: [true, 'Desktop image is required.']
    },
    mobileImage: {
      type: String,
      default: ''
    },
    ctaText: {
      type: String,
      trim: true,
      default: ''
    },
    ctaUrl: {
      type: String,
      trim: true,
      default: ''
    },
    displayPages: {
      type: [String],
      required: [true, 'At least one display page is required.'],
      default: ['Entire Website']
    },
    triggerType: {
      type: String,
      required: true,
      enum: [
        'On Page Load',
        'After X Seconds',
        'After User Scroll',
        'Before Opening Product Details',
        'After Opening Product Details',
        'On Add To Cart',
        'On Wishlist Click',
        'Exit Intent (Desktop)',
        'Manual Trigger'
      ],
      default: 'On Page Load'
    },
    delaySeconds: {
      type: Number,
      default: 0
    },
    repeatFrequency: {
      type: String,
      enum: [
        'Show Once',
        'Every 30 Seconds',
        'Every 60 Seconds',
        'Every 5 Minutes',
        'Every 10 Minutes',
        'Custom'
      ],
      default: 'Show Once'
    },
    repeatCustomSeconds: {
      type: Number,
      default: 0
    },
    maxDisplaysPerSession: {
      type: Number,
      default: 1
    },
    priority: {
      type: Number,
      default: 1
    },
    animation: {
      type: String,
      enum: [
        'Fade',
        'Scale',
        'Slide Up',
        'Slide Down',
        'Zoom',
        'Rotate',
        'Bounce'
      ],
      default: 'Fade'
    },
    popupSize: {
      type: String,
      enum: ['Small', 'Medium', 'Large', 'Full Screen'],
      default: 'Medium'
    },
    showCloseButton: {
      type: Boolean,
      default: true
    },
    closeOnOverlayClick: {
      type: Boolean,
      default: true
    },
    closeOnEsc: {
      type: Boolean,
      default: true
    },
    disableBackgroundScroll: {
      type: Boolean,
      default: true
    },
    startDate: {
      type: Date,
      default: Date.now
    },
    endDate: {
      type: Date
    },
    status: {
      type: String,
      enum: ['Active', 'Inactive', 'Draft'],
      default: 'Draft'
    },
    createdBy: {
      type: String,
      default: ''
    },
    updatedBy: {
      type: String,
      default: ''
    },
    isDeleted: {
      type: Boolean,
      default: false
    },
    // Analytics
    views: {
      type: Number,
      default: 0
    },
    clicks: {
      type: Number,
      default: 0
    },
    closes: {
      type: Number,
      default: 0
    }
  },
  {
    timestamps: true
  }
);

const Popup = mongoose.models.Popup || mongoose.model('Popup', popupSchema);
export default Popup;
