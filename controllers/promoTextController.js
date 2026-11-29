import PromoText from '../models/PromoText.js';

const sendResponse = (res, statusCode, success, message, data = {}) => {
  return res.status(statusCode).json({
    success,
    message,
    ...data
  });
};

export const createPromoText = async (req, res, next) => {
  try {
    const { text, link, status, placement, backgroundColor, textColor, displayOrder } = req.body;

    if (!text || !text.trim()) {
      return sendResponse(res, 400, false, 'Promotion text content is required.');
    }

    const promo = await PromoText.create({
      text: text.trim(),
      link: link || '',
      status: status || 'Active',
      placement: placement || 'Header Marquee',
      backgroundColor: backgroundColor || '#fef3c7',
      textColor: textColor || '#78350f',
      displayOrder: displayOrder || 0
    });

    return sendResponse(res, 201, true, 'Promotion text created successfully.', { promo });
  } catch (error) {
    next(error);
  }
};

export const getPromoTexts = async (req, res, next) => {
  try {
    const promos = await PromoText.find({ isDeleted: false }).sort({ displayOrder: 1, createdAt: -1 });
    return sendResponse(res, 200, true, 'Promotion texts fetched successfully.', { promos });
  } catch (error) {
    next(error);
  }
};

export const getActivePromoTexts = async (req, res, next) => {
  try {
    const promos = await PromoText.find({
      status: 'Active',
      isDeleted: false
    }).sort({ displayOrder: 1, createdAt: -1 });

    return sendResponse(res, 200, true, 'Active promotion texts fetched successfully.', { promos });
  } catch (error) {
    next(error);
  }
};

export const updatePromoText = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { text, link, status, placement, backgroundColor, textColor, displayOrder } = req.body;

    const promo = await PromoText.findOne({ _id: id, isDeleted: false });
    if (!promo) {
      return sendResponse(res, 404, false, 'Promotion text not found.');
    }

    if (text !== undefined) promo.text = text.trim();
    if (link !== undefined) promo.link = link;
    if (status !== undefined) promo.status = status;
    if (placement !== undefined) promo.placement = placement;
    if (backgroundColor !== undefined) promo.backgroundColor = backgroundColor.trim();
    if (textColor !== undefined) promo.textColor = textColor.trim();
    if (displayOrder !== undefined) promo.displayOrder = displayOrder;

    await promo.save();
    return sendResponse(res, 200, true, 'Promotion text updated successfully.', { promo });
  } catch (error) {
    next(error);
  }
};

export const deletePromoText = async (req, res, next) => {
  try {
    const { id } = req.params;
    const promo = await PromoText.findOne({ _id: id, isDeleted: false });
    if (!promo) {
      return sendResponse(res, 404, false, 'Promotion text not found.');
    }

    promo.isDeleted = true;
    await promo.save();

    return sendResponse(res, 200, true, 'Promotion text deleted successfully.');
  } catch (error) {
    next(error);
  }
};
