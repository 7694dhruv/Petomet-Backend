import mongoose from 'mongoose';

const bannerSchema = new mongoose.Schema(
  {
    // --- Basic Content ---
    title: { type: String, required: true },
    subtitle: { type: String, default: '' },
    description: { type: String, default: '' },
    buttonText: { type: String, default: '' },
    buttonUrl: { type: String, default: '' },
    desktopImage: { type: String, required: true },
    tabletImage: { type: String, default: '' },
    mobileImage: { type: String, default: '' },

    //1. COLORS & BACKGROUND
    bgColor: { type: String, default: '#ffffff' }, // Solid fallback background
    textColor: { type: String, default: '#000000' }, // Title color
    subtitleColor: { type: String, default: '#4b5563' },
    descriptionColor: { type: String, default: '#6b7280' },

    // Overlay & Gradient
    overlayColor: { type: String, default: '#000000' },
    overlayOpacity: { type: Number, default: 0.4, min: 0, max: 1 },
    enableGradient: { type: Boolean, default: true },
    gradientStart: { type: String, default: 'rgba(0, 0, 0, 0.8)' },
    gradientEnd: { type: String, default: 'rgba(0, 0, 0, 0)' },
    gradientDirection: { type: String, default: 'to right' }, // 'to right', 'to bottom', '135deg'

    
    //2. TYPOGRAPHY & ALIGNMENT
    fontFamily: { type: String, default: 'inherit' }, // e.g. 'Inter, sans-serif'
    textAlign: { type: String, default: 'left' }, // 'left', 'center', 'right'
    contentPosition: { type: String, default: 'center' }, // Vertical align: 'flex-start', 'center', 'flex-end'
    
    // Font Sizes (Desktop vs Mobile)
    titleFontSizeDesktop: { type: Number, default: 36 }, // in px
    titleFontSizeMobile: { type: Number, default: 24 }, // in px
    titleFontWeight: { type: String, default: '700' }, // '400', '600', '700', '900'

    subtitleFontSize: { type: Number, default: 18 },
    descriptionFontSize: { type: Number, default: 14 },

    //3. LAYOUT, SPACING & BORDERS
    
    minHeightDesktop: { type: Number, default: 450 }, // in px
    minHeightMobile: { type: Number, default: 300 },
    paddingDesktop: { type: Number, default: 40 }, // in px
    paddingMobile: { type: Number, default: 20 },
    borderRadius: { type: Number, default: 16 }, // in px
    boxShadow: { type: String, default: '0 10px 25px -5px rgba(0, 0, 0, 0.1)' },

    //4. BUTTON CUSTOMIZATION
    buttonBgColor: { type: String, default: '#2563eb' },
    buttonHoverBgColor: { type: String, default: '#1d4ed8' },
    buttonTextColor: { type: String, default: '#ffffff' },
    buttonHoverTextColor: { type: String, default: '#ffffff' },
    buttonFontSize: { type: Number, default: 14 },
    buttonFontWeight: { type: String, default: '600' },
    buttonPadding: { type: String, default: '12px 28px' },
    buttonBorderRadius: { type: Number, default: 8 },
    buttonBorderColor: { type: String, default: '#2563eb' },
    buttonBorderWidth: { type: Number, default: 0 }, // 0, 1, 2 in px

    
    // 5. BADGE / ACCENT TAG (Optional)
    badgeText: { type: String, default: '' }, // e.g. "SPECIAL OFFER"
    badgeBgColor: { type: String, default: '#ef4444' },
    badgeTextColor: { type: String, default: '#ffffff' },

    // Status & Location
    location: { type: String, required: true },
    status: { type: String, default: 'Active' }
  },
  { timestamps: true }
);

const Banner = mongoose.models.Banner || mongoose.model('Banner', bannerSchema);
export default Banner;
