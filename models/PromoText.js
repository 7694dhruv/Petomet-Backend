import mongoose from 'mongoose';

const promoTextSchema = new mongoose.Schema(
  {
    text: {
      type: String,
      required: [true, 'Promotion text is required.'],
      trim: true
    },
    link: {
      type: String,
      trim: true,
      default: ''
    },
    status: {
      type: String,
      enum: ['Active', 'Inactive'],
      default: 'Active'
    },
    placement: {
      type: String,
      enum: ['Header Marquee', 'Home Middle Strip'],
      default: 'Header Marquee'
    },
    backgroundColor: {
      type: String,
      trim: true,
      default: '#fef3c7'
    },
    textColor: {
      type: String,
      trim: true,
      default: '#78350f'
    },
    displayOrder: {
      type: Number,
      default: 0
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

const PromoText = mongoose.models.PromoText || mongoose.model('PromoText', promoTextSchema);
export default PromoText;
