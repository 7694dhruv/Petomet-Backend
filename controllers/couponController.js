import Coupon from '../models/Coupon.js';

const sendResponse = (res, statusCode, success, message, data = {}) => {
  return res.status(statusCode).json({
    success,
    message,
    ...data
  });
};

// @desc    Create a new coupon
// @route   POST /api/coupons
// @access  Private (Admin/Super Admin)
export const createCoupon = async (req, res, next) => {
  try {
    const {
      code,
      discountType,
      discountValue,
      minCartAmount,
      maxDiscountAmount,
      startDate,
      endDate,
      isActive
    } = req.body;

    if (!code || !code.trim()) {
      return sendResponse(res, 400, false, 'Coupon code is required.');
    }
    if (!discountValue || isNaN(discountValue) || discountValue <= 0) {
      return sendResponse(res, 400, false, 'Valid discount value is required.');
    }

    const uppercaseCode = code.trim().toUpperCase();

    // Check if duplicate code exists
    const duplicate = await Coupon.findOne({ code: uppercaseCode, isDeleted: false });
    if (duplicate) {
      return sendResponse(res, 400, false, 'A coupon with this code already exists.');
    }

    const coupon = await Coupon.create({
      code: uppercaseCode,
      discountType: discountType || 'Percentage',
      discountValue: parseFloat(discountValue),
      minCartAmount: parseFloat(minCartAmount) || 0,
      maxDiscountAmount: maxDiscountAmount ? parseFloat(maxDiscountAmount) : null,
      startDate: startDate ? new Date(startDate) : null,
      endDate: endDate ? new Date(endDate) : null,
      isActive: isActive !== undefined ? isActive : true
    });

    return sendResponse(res, 201, true, 'Coupon created successfully.', { coupon });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all coupons (Admin)
// @route   GET /api/coupons
// @access  Private (Admin/Super Admin)
export const getCoupons = async (req, res, next) => {
  try {
    const coupons = await Coupon.find({ isDeleted: false }).sort({ createdAt: -1 });
    return sendResponse(res, 200, true, 'Coupons fetched successfully.', { coupons });
  } catch (error) {
    next(error);
  }
};

// @desc    Get soft-deleted coupons (Admin)
// @route   GET /api/coupons/deleted
// @access  Private (Admin/Super Admin)
export const getDeletedCoupons = async (req, res, next) => {
  try {
    const coupons = await Coupon.find({ isDeleted: true }).sort({ updatedAt: -1 });
    return sendResponse(res, 200, true, 'Deleted coupons fetched successfully.', { coupons });
  } catch (error) {
    next(error);
  }
};

// @desc    Update an existing coupon
// @route   PUT /api/coupons/:id
// @access  Private (Admin/Super Admin)
export const updateCoupon = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      code,
      discountType,
      discountValue,
      minCartAmount,
      maxDiscountAmount,
      startDate,
      endDate,
      isActive
    } = req.body;

    const coupon = await Coupon.findOne({ _id: id, isDeleted: false });
    if (!coupon) {
      return sendResponse(res, 404, false, 'Coupon not found.');
    }

    if (code !== undefined) {
      const uppercaseCode = code.trim().toUpperCase();
      const duplicate = await Coupon.findOne({ code: uppercaseCode, _id: { $ne: id }, isDeleted: false });
      if (duplicate) {
        return sendResponse(res, 400, false, 'A coupon with this code already exists.');
      }
      coupon.code = uppercaseCode;
    }

    if (discountType !== undefined) coupon.discountType = discountType;
    if (discountValue !== undefined) coupon.discountValue = parseFloat(discountValue);
    if (minCartAmount !== undefined) coupon.minCartAmount = parseFloat(minCartAmount);
    if (maxDiscountAmount !== undefined) coupon.maxDiscountAmount = maxDiscountAmount ? parseFloat(maxDiscountAmount) : null;
    if (startDate !== undefined) coupon.startDate = startDate ? new Date(startDate) : null;
    if (endDate !== undefined) coupon.endDate = endDate ? new Date(endDate) : null;
    if (isActive !== undefined) coupon.isActive = isActive;

    await coupon.save();
    return sendResponse(res, 200, true, 'Coupon updated successfully.', { coupon });
  } catch (error) {
    next(error);
  }
};

// @desc    Soft Delete a coupon
// @route   DELETE /api/coupons/:id
// @access  Private (Admin/Super Admin)
export const deleteCoupon = async (req, res, next) => {
  try {
    const { id } = req.params;
    const coupon = await Coupon.findOne({ _id: id, isDeleted: false });
    if (!coupon) {
      return sendResponse(res, 404, false, 'Coupon not found.');
    }

    coupon.isDeleted = true;
    await coupon.save();

    return sendResponse(res, 200, true, 'Coupon soft-deleted successfully.');
  } catch (error) {
    next(error);
  }
};

// @desc    Restore a soft-deleted coupon
// @route   PUT /api/coupons/:id/restore
// @access  Private (Admin/Super Admin)
export const restoreCoupon = async (req, res, next) => {
  try {
    const { id } = req.params;
    const coupon = await Coupon.findOne({ _id: id, isDeleted: true });
    if (!coupon) {
      return sendResponse(res, 404, false, 'Coupon not found in trash.');
    }

    coupon.isDeleted = false;
    coupon.isActive = true; // Auto-activate upon restore
    await coupon.save();

    return sendResponse(res, 200, true, 'Coupon restored successfully.', { coupon });
  } catch (error) {
    next(error);
  }
};

// @desc    Permanently Delete a coupon
// @route   DELETE /api/coupons/:id/permanent
// @access  Private (Super Admin Only)
export const permanentlyDeleteCoupon = async (req, res, next) => {
  try {
    const { id } = req.params;
    const coupon = await Coupon.findById(id);
    if (!coupon) {
      return sendResponse(res, 404, false, 'Coupon not found.');
    }

    await Coupon.findByIdAndDelete(id);

    return sendResponse(res, 200, true, 'Coupon permanently deleted from database.');
  } catch (error) {
    next(error);
  }
};

// @desc    Validate a coupon code (Public Cart/Checkout validation)
// @route   POST /api/coupons/validate
// @access  Public
export const validateCoupon = async (req, res, next) => {
  try {
    const { code, cartTotal } = req.body;

    if (!code || !code.trim()) {
      return sendResponse(res, 400, false, 'Please enter a coupon code.');
    }

    const total = parseFloat(cartTotal);
    if (isNaN(total) || total < 0) {
      return sendResponse(res, 400, false, 'Invalid cart total provided.');
    }

    const coupon = await Coupon.findOne({
      code: code.trim().toUpperCase(),
      isDeleted: false
    });

    if (!coupon) {
      return sendResponse(res, 404, false, 'Invalid coupon code.');
    }

    if (!coupon.isActive) {
      return sendResponse(res, 400, false, 'This coupon is currently inactive.');
    }

    // Date range validation
    const now = new Date();
    if (coupon.startDate && now < coupon.startDate) {
      return sendResponse(res, 400, false, 'This coupon is not active yet.');
    }
    if (coupon.endDate && now > coupon.endDate) {
      return sendResponse(res, 400, false, 'This coupon has expired.');
    }

    // Minimum cart value validation
    if (total < coupon.minCartAmount) {
      return sendResponse(
        res,
        400,
        false,
        `Minimum cart total of ₹${coupon.minCartAmount.toLocaleString('en-IN')} is required to apply this coupon.`
      );
    }

    // Calculate discount amount
    let discountAmount = 0;
    if (coupon.discountType === 'Percentage') {
      discountAmount = total * (coupon.discountValue / 100);
      if (coupon.maxDiscountAmount && discountAmount > coupon.maxDiscountAmount) {
        discountAmount = coupon.maxDiscountAmount;
      }
    } else if (coupon.discountType === 'Flat') {
      discountAmount = coupon.discountValue;
      if (discountAmount > total) {
        discountAmount = total;
      }
    }

    discountAmount = Math.round(discountAmount * 100) / 100;

    return sendResponse(res, 200, true, 'Coupon applied successfully!', {
      coupon: {
        code: coupon.code,
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
        minCartAmount: coupon.minCartAmount
      },
      discountAmount
    });
  } catch (error) {
    next(error);
  }
};
