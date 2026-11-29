import Category from '../models/Category.js';
import AuditLog from '../models/AuditLog.js';

// Helper to generate unique slug for category
const generateCategorySlug = async (name, currentId = null) => {
  let slug = name
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')       // Replace spaces with -
    .replace(/[^\w\-]+/g, '')   // Remove all non-word chars
    .replace(/\-\-+/g, '-')     // Replace multiple - with single -
    .replace(/^-+/, '')         // Trim - from start
    .replace(/-+$/, '');        // Trim - from end

  if (!slug) {
    slug = 'uncategorized';
  }

  let uniqueSlug = slug;
  let counter = 1;

  while (true) {
    const query = { slug: uniqueSlug, isDeleted: { $ne: true } };
    if (currentId) {
      query._id = { $ne: currentId };
    }
    const existing = await Category.findOne(query);
    if (!existing) {
      break;
    }
    uniqueSlug = `${slug}-${counter}`;
    counter++;
  }
  return uniqueSlug;
};

// Create Category
export const createCategory = async (req, res, next) => {
  try {
    if (!req.admin) {
      return res.status(401).json({ success: false, message: 'Unauthorized. Session is missing or invalid.' });
    }
    const { name, slug, description, status = 'Active', isFeatured } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Category name is required.' });
    }

    // Check duplicate name
    const duplicate = await Category.findOne({ name: name.trim(), isDeleted: false });
    if (duplicate) {
      return res.status(400).json({ message: 'Category with this name already exists.' });
    }

    let finalSlug = slug;
    if (finalSlug && typeof finalSlug === 'string') {
      finalSlug = finalSlug.trim().toLowerCase();
    }
    if (!finalSlug) {
      finalSlug = await generateCategorySlug(name);
    } else {
      const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
      if (!slugRegex.test(finalSlug)) {
        return res.status(400).json({ message: 'Slug must contain only lowercase letters, numbers, and hyphens, and cannot start or end with a hyphen or contain consecutive hyphens.' });
      }
      const existingSlug = await Category.findOne({ slug: finalSlug, isDeleted: false });
      if (existingSlug) {
        return res.status(400).json({ message: 'This slug already exists. Please choose a unique slug.' });
      }
    }

    let image = '';
    if (req.files && req.files['image'] && req.files['image'][0]) {
      image = `/uploads/${req.files['image'][0].filename}`;
    }

    const isFeaturedBool = isFeatured === 'true' || isFeatured === true;
    if (isFeaturedBool) {
      await Category.updateMany({ isDeleted: false }, { $set: { isFeatured: false } });
    }

    const category = await Category.create({
      name: name.trim(),
      slug: finalSlug,
      description: description ? description.trim() : '',
      image,
      isFeatured: isFeatured === 'true' || isFeatured === true,
      status
    });

    // Write Audit Log
    await AuditLog.create({
      adminId: req.admin?._id || null,
      adminEmail: req.admin?.email || 'System',
      adminName: req.admin?.name || 'System',
      adminRole: req.admin?.role || 'SYSTEM',
      action: 'CATEGORY_CREATED',
      details: `Category '${category.name}' created.`,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent']
    });

    return res.status(201).json(category);
  } catch (error) {
    next(error);
  }
};

// Get all Categories
export const getCategories = async (req, res, next) => {
  try {
    const { search, status, sortBy = 'newest', page = 1, limit = 20, showDeleted } = req.query;

    const query = {};

    if (showDeleted === 'true' || status === 'Deleted') {
      if (!req.admin) {
        return res.status(401).json({
          success: false,
          message: 'Unauthorized: Authentication required to view archived or deleted categories.'
        });
      }
      if (req.admin?.role !== 'SUPER_ADMIN') {
        return res.status(403).json({
          success: false,
          message: 'Access denied: Only SUPER_ADMIN can view archived/deleted categories.'
        });
      }
      query.isDeleted = true;
    } else {
      query.isDeleted = false;
    }

    if (search && search.trim()) {
      query.name = new RegExp(search.trim(), 'i');
    }

    if (status && status !== 'All' && status !== 'Deleted') {
      query.status = status;
    }

    const limitNum = parseInt(limit);
    const skip = (parseInt(page) - 1) * limitNum;

    let sortOption = { createdAt: -1 };
    if (sortBy === 'oldest') {
      sortOption = { createdAt: 1 };
    } else if (sortBy === 'name') {
      sortOption = { name: 1 };
    }

    const total = await Category.countDocuments(query);
    const categories = await Category.find(query)
      .populate('deletedBy', 'name email role')
      .sort(sortOption)
      .skip(skip)
      .limit(limitNum);

    const transformedCategories = categories.map(cat => {
      const catObj = cat.toObject();
      if (catObj.isDeleted) {
        if (!catObj.deletedBy) {
          catObj.deletedBy = null;
          // Determine if deletedBy was actually an ID or null
          const rawDeletedBy = cat.get('deletedBy');
          catObj.deletedByName = rawDeletedBy ? "Unknown" : "System";
        } else {
          catObj.deletedByName = catObj.deletedBy.name || "Unknown";
        }
      }
      return catObj;
    });

    const pages = Math.ceil(total / limitNum);

    return res.status(200).json({
      success: true,
      categories: transformedCategories,
      total,
      pages,
      currentPage: parseInt(page),
      message: 'Categories fetched successfully.'
    });
  } catch (error) {
    next(error);
  }
};

// Get single Category by ID
export const getCategoryById = async (req, res, next) => {
  try {
    const category = await Category.findOne({ _id: req.params.id, isDeleted: false });
    if (!category) {
      return res.status(404).json({ message: 'Category not found.' });
    }
    return res.status(200).json(category);
  } catch (error) {
    next(error);
  }
};

// Update Category
export const updateCategory = async (req, res, next) => {
  try {
    if (!req.admin) {
      return res.status(401).json({ success: false, message: 'Unauthorized. Session is missing or invalid.' });
    }
    const { id } = req.params;
    const { name, slug, description, status, isFeatured } = req.body;

    const category = await Category.findOne({ _id: id, isDeleted: false });
    if (!category) {
      return res.status(404).json({ message: 'Category not found.' });
    }

    if (name && name.trim() && name.trim() !== category.name) {
      const duplicate = await Category.findOne({ name: name.trim(), _id: { $ne: id }, isDeleted: false });
      if (duplicate) {
        return res.status(400).json({ message: 'Category with this name already exists.' });
      }
      category.name = name.trim();
    }

    if (slug !== undefined) {
      if (typeof slug !== 'string' || !slug.trim()) {
        return res.status(400).json({ message: 'Slug URL is required.' });
      }
      const finalSlug = slug.trim().toLowerCase();
      const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
      if (!slugRegex.test(finalSlug)) {
        return res.status(400).json({ message: 'Slug must contain only lowercase letters, numbers, and hyphens, and cannot start or end with a hyphen or contain consecutive hyphens.' });
      }
      const existingSlug = await Category.findOne({ slug: finalSlug, _id: { $ne: id }, isDeleted: false });
      if (existingSlug) {
        return res.status(400).json({ message: 'This slug already exists. Please choose a unique slug.' });
      }
      category.slug = finalSlug;
    } else if (name && name.trim() && name.trim() !== category.name) {
      category.slug = await generateCategorySlug(name, id);
    }

    if (description !== undefined) {
      category.description = description.trim();
    }
    if (status !== undefined) {
      category.status = status;
    }
    if (isFeatured !== undefined) {
      const isFeaturedBool = isFeatured === 'true' || isFeatured === true;
      category.isFeatured = isFeaturedBool;
      if (isFeaturedBool) {
        await Category.updateMany({ _id: { $ne: id }, isDeleted: false }, { $set: { isFeatured: false } });
      }
    }

    if (req.files && req.files['image'] && req.files['image'][0]) {
      category.image = `/uploads/${req.files['image'][0].filename}`;
    } else if (req.body.image === '') {
      category.image = '';
    }

    await category.save();

    // Write Audit Log
    await AuditLog.create({
      adminId: req.admin?._id || null,
      adminEmail: req.admin?.email || 'System',
      adminName: req.admin?.name || 'System',
      adminRole: req.admin?.role || 'SYSTEM',
      action: 'CATEGORY_UPDATED',
      details: `Category '${category.name}' details updated.`,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent']
    });

    return res.status(200).json(category);
  } catch (error) {
    next(error);
  }
};

// Soft delete Category
export const deleteCategory = async (req, res, next) => {
  try {
    if (!req.admin) {
      return res.status(401).json({ success: false, message: 'Unauthorized. Session is missing or invalid.' });
    }
    const { id } = req.params;
    const category = await Category.findOne({ _id: id, isDeleted: false });
    if (!category) {
      return res.status(404).json({ message: 'Category not found.' });
    }

    category.isDeleted = true;
    category.status = 'Inactive';
    category.deletedAt = new Date();
    category.deletedBy = req.admin?._id || null;
    await category.save();

    // Write Audit Log
    await AuditLog.create({
      adminId: req.admin?._id || null,
      adminEmail: req.admin?.email || 'System',
      adminName: req.admin?.name || 'System',
      adminRole: req.admin?.role || 'SYSTEM',
      action: 'CATEGORY_DELETED',
      details: `Category '${category.name}' soft deleted.`,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent']
    });

    return res.status(200).json({ message: 'Category successfully soft deleted.' });
  } catch (error) {
    next(error);
  }
};

// Restore Category (SUPER_ADMIN only)
export const restoreCategory = async (req, res, next) => {
  try {
    if (!req.admin) {
      return res.status(401).json({ success: false, message: 'Unauthorized. Session is missing or invalid.' });
    }
    const { id } = req.params;
    const category = await Category.findOne({ _id: id, isDeleted: true });
    if (!category) {
      return res.status(404).json({ message: 'Soft-deleted Category not found.' });
    }

    category.isDeleted = false;
    category.deletedAt = null;
    category.deletedBy = null;
    category.status = 'Active';
    await category.save();

    // Write Audit Log
    await AuditLog.create({
      adminId: req.admin?._id || null,
      adminEmail: req.admin?.email || 'System',
      adminName: req.admin?.name || 'System',
      adminRole: req.admin?.role || 'SYSTEM',
      action: 'CATEGORY_RESTORED',
      details: `Category '${category.name}' restored.`,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent']
    });

    return res.status(200).json(category);
  } catch (error) {
    next(error);
  }
};

// Permanent Delete Category (SUPER_ADMIN only)
export const permanentDeleteCategory = async (req, res, next) => {
  try {
    if (!req.admin) {
      return res.status(401).json({ success: false, message: 'Unauthorized. Session is missing or invalid.' });
    }
    const { id } = req.params;
    const category = await Category.findOne({ _id: id });
    if (!category) {
      return res.status(404).json({ message: 'Category not found.' });
    }

    await Category.findByIdAndDelete(id);

    // Write Audit Log
    await AuditLog.create({
      adminId: req.admin?._id || null,
      adminEmail: req.admin?.email || 'System',
      adminName: req.admin?.name || 'System',
      adminRole: req.admin?.role || 'SYSTEM',
      action: 'CATEGORY_PERMANENTLY_DELETED',
      details: `Category '${category.name}' permanently deleted.`,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent']
    });

    return res.status(200).json({ message: 'Category permanently deleted from system.' });
  } catch (error) {
    next(error);
  }
};
