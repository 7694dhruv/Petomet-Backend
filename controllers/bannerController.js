import Banner from '../models/Banner.js';

const sendResponse = (res, statusCode, success, message, data = {}) => {
  return res.status(statusCode).json({
    success,
    message,
    ...data
  });
};

export const createBanner = async (req, res, next) => {
  try {
    const {
      title,
      subtitle,
      description,
      buttonText,
      buttonUrl,
      location,
      displayOrder,
      status,
      openInNewTab,
      startDate,
      endDate
    } = req.body;

    if (!title || !title.trim()) {
      return sendResponse(res, 400, false, 'Banner title is required.');
    }
    if (!location) {
      return sendResponse(res, 400, false, 'Banner location is required.');
    }
    if (!startDate) {
      return sendResponse(res, 400, false, 'Start date is required.');
    }
    if (!endDate) {
      return sendResponse(res, 400, false, 'End date is required.');
    }

    // Extract image paths from req.body (populated by sharpResizer middleware)
    const { desktopImage, tabletImage, mobileImage } = req.body;

    if (!desktopImage) {
      return sendResponse(res, 400, false, 'Desktop banner image is required.');
    }

    const banner = await Banner.create({
      ...req.body,
      title: title.trim(),
      subtitle: subtitle || '',
      description: description || '',
      buttonText: buttonText || '',
      buttonUrl: buttonUrl || '',
      desktopImage,
      tabletImage: tabletImage || '',
      mobileImage: mobileImage || '',
      location,
      displayOrder: Number(displayOrder) || 0,
      status: status || 'Active',
      isDeleted: false,
      openInNewTab: openInNewTab === 'true' || openInNewTab === true,
      startDate: startDate ? new Date(startDate) : new Date(),
      endDate: endDate ? new Date(endDate) : new Date(Date.now() + 3650 * 24 * 60 * 60 * 1000),
      createdBy: req.admin ? req.admin.name : 'System',
      lastUpdatedBy: req.admin ? req.admin.name : 'System'
    });

    return sendResponse(res, 201, true, 'Banner created successfully.', { banner });
  } catch (error) {
    next(error);
  }
};

export const getBanners = async (req, res, next) => {
  try {
    const query = {};

    // Exclude soft deleted banners unless specifically requested
    if (req.query.includeDeleted === 'true') {
      // Do nothing, fetch all including deleted
    } else if (req.query.isDeleted === 'true') {
      query.isDeleted = true;
    } else {
      query.isDeleted = { $ne: true };
    }

    if (req.query.location && req.query.location !== 'All') {
      query.location = new RegExp(`^${req.query.location.trim()}$`, 'i');
    }
    if (req.query.status && req.query.status !== 'All') {
      query.status = req.query.status;
    }

    const banners = await Banner.find(query).sort({ displayOrder: 1, createdAt: -1 });
    return sendResponse(res, 200, true, 'Banners fetched successfully.', { banners });
  } catch (error) {
    next(error);
  }
};

export const getBannerById = async (req, res, next) => {
  try {
    const banner = await Banner.findById(req.params.id);
    if (!banner) {
      return sendResponse(res, 404, false, 'Banner not found.');
    }
    return sendResponse(res, 200, true, 'Banner fetched successfully.', { banner });
  } catch (error) {
    next(error);
  }
};

export const updateBanner = async (req, res, next) => {
  try {
    const banner = await Banner.findById(req.params.id);
    if (!banner) {
      return sendResponse(res, 404, false, 'Banner not found.');
    }

    // Dynamic update for all schema fields in req.body
    const numericFields = [
      'displayOrder',
      'titleFontSizeDesktop',
      'titleFontSizeMobile',
      'subtitleFontSize',
      'descriptionFontSize',
      'minHeightDesktop',
      'paddingDesktop',
      'borderRadius',
      'overlayOpacity',
      'buttonFontSize',
      'buttonBorderRadius',
      'buttonBorderWidth'
    ];

    Object.keys(req.body).forEach((key) => {
      if (key === 'openInNewTab') {
        banner.openInNewTab = req.body[key] === 'true' || req.body[key] === true;
      } else if (key === 'startDate' || key === 'endDate') {
        if (req.body[key] && req.body[key] !== 'null' && req.body[key] !== '') {
          banner[key] = new Date(req.body[key]);
        }
      } else if (numericFields.includes(key)) {
        const val = req.body[key];
        if (val !== undefined && val !== null && val !== 'null' && val !== '') {
          const num = Number(val);
          if (!isNaN(num)) {
            banner[key] = num;
          }
        }
      } else if (req.body[key] !== undefined && req.body[key] !== null && req.body[key] !== 'null' && key !== '_id') {
        banner[key] = req.body[key];
      }
    });

    banner.lastUpdatedBy = req.admin ? req.admin.name : 'System';

    await banner.save();
    return sendResponse(res, 200, true, 'Banner updated successfully.', { banner });
  } catch (error) {
    next(error);
  }
};

export const deleteBanner = async (req, res, next) => {
  try {
    const banner = await Banner.findByIdAndDelete(req.params.id);
    if (!banner) {
      return sendResponse(res, 404, false, 'Banner not found.');
    }

    return sendResponse(res, 200, true, 'Banner permanently deleted successfully.');
  } catch (error) {
    next(error);
  }
};

export const restoreBanner = async (req, res, next) => {
  try {
    const banner = await Banner.findById(req.params.id);
    if (!banner) {
      return sendResponse(res, 404, false, 'Banner not found.');
    }

    banner.isDeleted = false;
    banner.lastUpdatedBy = req.admin ? req.admin.name : 'System';
    await banner.save();

    return sendResponse(res, 200, true, 'Banner restored successfully.', { banner });
  } catch (error) {
    next(error);
  }
};

export const patchBannerStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!status || !['Active', 'Inactive'].includes(status)) {
      return sendResponse(res, 400, false, 'Valid status is required.');
    }

    const banner = await Banner.findById(req.params.id);
    if (!banner) {
      return sendResponse(res, 404, false, 'Banner not found.');
    }

    banner.status = status;
    banner.lastUpdatedBy = req.admin ? req.admin.name : 'System';
    await banner.save();

    return sendResponse(res, 200, true, 'Banner status updated successfully.', { banner });
  } catch (error) {
    next(error);
  }
};

export const reorderBanners = async (req, res, next) => {
  try {
    const { ids } = req.body;
    if (!ids || !Array.isArray(ids)) {
      return sendResponse(res, 400, false, 'Invalid request format. Expected an array of banner IDs.');
    }

    const updatePromises = ids.map((id, index) => 
      Banner.findByIdAndUpdate(id, { 
        displayOrder: index,
        lastUpdatedBy: req.admin ? req.admin.name : 'System'
      }, { new: true })
    );

    await Promise.all(updatePromises);
    return sendResponse(res, 200, true, 'Banners reordered successfully.');
  } catch (error) {
    next(error);
  }
};

export const getBannersByLocation = async (req, res, next) => {
  try {
    const { location } = req.params;
    const decodedLocation = decodeURIComponent(location).trim();

    const banners = await Banner.find({
      location: new RegExp(`^${decodedLocation}$`, 'i'),
      status: 'Active',
      isDeleted: { $ne: true }
    }).sort({ displayOrder: 1 });

    return sendResponse(res, 200, true, `Banners for location "${decodedLocation}" fetched successfully.`, { banners });
  } catch (error) {
    next(error);
  }
};
