import ShippingSettings from '../models/ShippingSettings.js';

const sendResponse = (res, statusCode, success, message, data = {}) => {
  return res.status(statusCode).json({
    success,
    message,
    ...data
  });
};

export const getShippingSettings = async (req, res, next) => {
  try {
    let settings = await ShippingSettings.findOne();
    if (!settings) {
      // Create a default settings document
      settings = await ShippingSettings.create({
        shippingEnabled: false,
        shippingType: 'fixed',
        shippingCharge: 0,
        freeShippingEnabled: false,
        freeShippingMinimum: 0,
        maxShippingCharge: 0,
        applyGSTOnShipping: false,
        shippingGSTRate: 0,
        shippingLabel: 'Shipping',
        estimatedDelivery: '',
        status: 'Active'
      });
    }
    return sendResponse(res, 200, true, 'Shipping settings retrieved successfully.', { settings });
  } catch (error) {
    next(error);
  }
};

export const updateShippingSettings = async (req, res, next) => {
  try {
    const {
      shippingEnabled,
      shippingType,
      shippingCharge,
      freeShippingEnabled,
      freeShippingMinimum,
      maxShippingCharge,
      applyGSTOnShipping,
      shippingGSTRate,
      shippingLabel,
      estimatedDelivery,
      status
    } = req.body;

    const updatedBy = req.admin?._id;

    // Validate request inputs before updating
    if (shippingEnabled) {
      if (shippingCharge === undefined || shippingCharge === null) {
        return sendResponse(res, 400, false, 'Shipping charge is required when shipping is enabled.');
      }
      if (Number(shippingCharge) < 0) {
        return sendResponse(res, 400, false, 'Shipping charge cannot be negative.');
      }
      if (shippingType === 'percentage' && Number(shippingCharge) > 100) {
        return sendResponse(res, 400, false, 'Shipping percentage rate cannot exceed 100%.');
      }
    }

    if (freeShippingEnabled && Number(freeShippingMinimum) < 0) {
      return sendResponse(res, 400, false, 'Free shipping minimum order value cannot be negative.');
    }

    if (Number(maxShippingCharge) < 0) {
      return sendResponse(res, 400, false, 'Maximum shipping charge cannot be negative.');
    }

    let settings = await ShippingSettings.findOne();
    if (!settings) {
      settings = new ShippingSettings();
    }

    settings.shippingEnabled = shippingEnabled ?? settings.shippingEnabled;
    settings.shippingType = shippingType ?? settings.shippingType;
    settings.shippingCharge = shippingCharge !== undefined ? Number(shippingCharge) : settings.shippingCharge;
    settings.freeShippingEnabled = freeShippingEnabled ?? settings.freeShippingEnabled;
    settings.freeShippingMinimum = freeShippingMinimum !== undefined ? Number(freeShippingMinimum) : settings.freeShippingMinimum;
    settings.maxShippingCharge = maxShippingCharge !== undefined ? Number(maxShippingCharge) : settings.maxShippingCharge;
    settings.applyGSTOnShipping = applyGSTOnShipping ?? settings.applyGSTOnShipping;
    settings.shippingGSTRate = shippingGSTRate !== undefined ? Number(shippingGSTRate) : settings.shippingGSTRate;
    settings.shippingLabel = shippingLabel || settings.shippingLabel;
    settings.estimatedDelivery = estimatedDelivery !== undefined ? estimatedDelivery : settings.estimatedDelivery;
    settings.status = status || settings.status;
    settings.updatedBy = updatedBy;

    await settings.save();

    return sendResponse(res, 200, true, 'Shipping settings updated successfully.', { settings });
  } catch (error) {
    next(error);
  }
};
