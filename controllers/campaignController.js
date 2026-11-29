import Campaign from '../models/Campaign.js';
import Product from '../models/Product.js';

const sendResponse = (res, statusCode, success, message, data = {}) => {
  return res.status(statusCode).json({
    success,
    message,
    ...data
  });
};

export const createCampaign = async (req, res, next) => {
  try {
    const { title, product, originalPrice, dealPrice, endDate, totalStock, availableStock, status } = req.body;

    if (!product) {
      return sendResponse(res, 400, false, 'Product reference is required.');
    }
    if (!originalPrice || !dealPrice) {
      return sendResponse(res, 400, false, 'Original price and promo deal price are required.');
    }
    if (!endDate) {
      return sendResponse(res, 400, false, 'Expiration end date is required.');
    }

    const linkedProduct = await Product.findById(product);
    if (!linkedProduct) {
      return sendResponse(res, 404, false, 'Product not found.');
    }

    // Auto calculate discount percentage
    const discountPercentage = Math.round(((originalPrice - dealPrice) / originalPrice) * 100);

    const campaign = await Campaign.create({
      title: title || 'Deals of the week!',
      product,
      discountPercentage: discountPercentage > 0 ? discountPercentage : 0,
      originalPrice,
      dealPrice,
      endDate: new Date(endDate),
      totalStock: totalStock || 100,
      availableStock: availableStock || totalStock || 100,
      status: status || 'Active'
    });

    return sendResponse(res, 201, true, 'Campaign created successfully.', { campaign });
  } catch (error) {
    next(error);
  }
};

export const getCampaigns = async (req, res, next) => {
  try {
    const campaigns = await Campaign.find({ isDeleted: false })
      .populate('product', 'name sku image price status stock')
      .sort({ createdAt: -1 });

    const updatedCampaigns = campaigns.map(c => {
      const cObj = c.toObject();
      if (cObj.product) {
        cObj.availableStock = cObj.product.stock;
      }
      return cObj;
    });

    return sendResponse(res, 200, true, 'Campaigns fetched successfully.', { campaigns: updatedCampaigns });
  } catch (error) {
    next(error);
  }
};

export const getActiveCampaign = async (req, res, next) => {
  try {
    const currentDate = new Date();
    // Fetch the most recent active and non-expired campaign
    const campaign = await Campaign.findOne({
      status: 'Active',
      isDeleted: false,
      endDate: { $gt: currentDate }
    })
    .populate('product')
    .sort({ createdAt: -1 });

    let campaignObj = null;
    if (campaign) {
      campaignObj = campaign.toObject();
      if (campaignObj.product) {
        campaignObj.availableStock = campaignObj.product.stock;
      }
    }

    return sendResponse(res, 200, true, 'Active campaign fetched successfully.', { campaign: campaignObj });
  } catch (error) {
    next(error);
  }
};

export const updateCampaign = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { title, product, originalPrice, dealPrice, endDate, totalStock, availableStock, status } = req.body;

    const campaign = await Campaign.findOne({ _id: id, isDeleted: false });
    if (!campaign) {
      return sendResponse(res, 404, false, 'Campaign not found.');
    }

    if (title !== undefined) campaign.title = title.trim();
    if (product !== undefined) {
      const linkedProduct = await Product.findById(product);
      if (!linkedProduct) {
        return sendResponse(res, 404, false, 'Product not found.');
      }
      campaign.product = product;
    }
    if (originalPrice !== undefined) campaign.originalPrice = originalPrice;
    if (dealPrice !== undefined) campaign.dealPrice = dealPrice;
    
    // Recalculate discount percentage if prices updated
    const op = originalPrice !== undefined ? originalPrice : campaign.originalPrice;
    const dp = dealPrice !== undefined ? dealPrice : campaign.dealPrice;
    campaign.discountPercentage = Math.round(((op - dp) / op) * 100);

    if (endDate !== undefined) campaign.endDate = new Date(endDate);
    if (totalStock !== undefined) campaign.totalStock = totalStock;
    if (availableStock !== undefined) campaign.availableStock = availableStock;
    if (status !== undefined) campaign.status = status;

    await campaign.save();
    return sendResponse(res, 200, true, 'Campaign updated successfully.', { campaign });
  } catch (error) {
    next(error);
  }
};

export const deleteCampaign = async (req, res, next) => {
  try {
    const { id } = req.params;
    const campaign = await Campaign.findOne({ _id: id, isDeleted: false });
    if (!campaign) {
      return sendResponse(res, 404, false, 'Campaign not found.');
    }

    campaign.isDeleted = true;
    await campaign.save();

    return sendResponse(res, 200, true, 'Campaign deleted successfully.');
  } catch (error) {
    next(error);
  }
};
