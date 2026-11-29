import Brand from '../models/Brand.js';

// Helper for standardized API responses
const sendResponse = (res, statusCode, success, message, data = {}) => {
  return res.status(statusCode).json({
    success,
    message,
    ...data
  });
};

export const createBrand = async (req, res, next) => {
  try {
    const { name, slug, description, logo, status } = req.body;
    if (!name || !name.trim()) {
      return sendResponse(res, 400, false, 'Brand name is required.');
    }
    const cleanSlug = slug || name.toLowerCase().replace(/ & /g, '-').replace(/ /g, '-').replace(/[^\w\-]+/g, '');
    
    const duplicate = await Brand.findOne({ slug: cleanSlug.trim(), isDeleted: false });
    if (duplicate) {
      return sendResponse(res, 400, false, `Brand with slug "${cleanSlug}" already exists.`);
    }

    const brand = await Brand.create({
      name: name.trim(),
      slug: cleanSlug.trim(),
      description,
      logo,
      status
    });

    return sendResponse(res, 201, true, 'Brand created successfully.', { brand });
  } catch (error) {
    next(error);
  }
};

export const getBrands = async (req, res, next) => {
  try {
    const query = { isDeleted: false };
    if (req.query.status) {
      query.status = req.query.status;
    }
    const brands = await Brand.find(query).sort({ name: 1 });
    return sendResponse(res, 200, true, 'Brands fetched successfully.', { brands });
  } catch (error) {
    next(error);
  }
};

export const getBrandById = async (req, res, next) => {
  try {
    const brand = await Brand.findOne({ _id: req.params.id, isDeleted: false });
    if (!brand) {
      return sendResponse(res, 404, false, 'Brand not found.');
    }
    return sendResponse(res, 200, true, 'Brand fetched successfully.', { brand });
  } catch (error) {
    next(error);
  }
};

export const updateBrand = async (req, res, next) => {
  try {
    const { name, slug, description, logo, status } = req.body;
    const brand = await Brand.findOne({ _id: req.params.id, isDeleted: false });
    if (!brand) {
      return sendResponse(res, 404, false, 'Brand not found.');
    }

    if (name) brand.name = name.trim();
    if (slug) brand.slug = slug.trim().toLowerCase();
    if (description !== undefined) brand.description = description;
    if (logo !== undefined) brand.logo = logo;
    if (status) brand.status = status;

    await brand.save();
    return sendResponse(res, 200, true, 'Brand updated successfully.', { brand });
  } catch (error) {
    next(error);
  }
};

export const deleteBrand = async (req, res, next) => {
  try {
    const brand = await Brand.findOne({ _id: req.params.id, isDeleted: false });
    if (!brand) {
      return sendResponse(res, 404, false, 'Brand not found.');
    }

    brand.isDeleted = true;
    await brand.save();
    return sendResponse(res, 200, true, 'Brand deleted successfully.');
  } catch (error) {
    next(error);
  }
};
