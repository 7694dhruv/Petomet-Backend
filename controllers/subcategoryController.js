import Subcategory from '../models/Subcategory.js';
import Category from '../models/Category.js';
import AuditLog from '../models/AuditLog.js';

// Helper to generate unique slug for subcategory
const generateSubcategorySlug = async (name, currentId = null) => {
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
    slug = 'unsubcategorized';
  }

  let uniqueSlug = slug;
  let counter = 1;

  while (true) {
    const query = { slug: uniqueSlug, isDeleted: { $ne: true } };
    if (currentId) {
      query._id = { $ne: currentId };
    }
    const existing = await Subcategory.findOne(query);
    if (!existing) {
      break;
    }
    uniqueSlug = `${slug}-${counter}`;
    counter++;
  }
  return uniqueSlug;
};

// Create Subcategory
export const createSubcategory = async (req, res, next) => {
  try {
    if (!req.admin) {
      return res.status(401).json({ success: false, message: 'Unauthorized. Session is missing or invalid.' });
    }
    const { category, name, slug, description, status = 'Active' } = req.body;

    if (!category) {
      return res.status(400).json({ message: 'Parent category ID is required.' });
    }
    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Subcategory name is required.' });
    }

    // Verify parent category exists
    const parentCategory = await Category.findOne({ _id: category, isDeleted: false });
    if (!parentCategory) {
      return res.status(400).json({ message: 'Parent category does not exist or has been deleted.' });
    }

    // Check duplicate name
    const duplicate = await Subcategory.findOne({ name: name.trim(), isDeleted: false });
    if (duplicate) {
      return res.status(400).json({ message: 'Subcategory with this name already exists.' });
    }

    let finalSlug = slug;
    if (finalSlug && typeof finalSlug === 'string') {
      finalSlug = finalSlug.trim().toLowerCase();
    }
    if (!finalSlug) {
      finalSlug = await generateSubcategorySlug(name);
    } else {
      const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
      if (!slugRegex.test(finalSlug)) {
        return res.status(400).json({ message: 'Slug must contain only lowercase letters, numbers, and hyphens, and cannot start or end with a hyphen or contain consecutive hyphens.' });
      }
      const existingSlug = await Subcategory.findOne({ slug: finalSlug, isDeleted: false });
      if (existingSlug) {
        return res.status(400).json({ message: 'This slug already exists. Please choose a unique slug.' });
      }
    }

    const subcategory = await Subcategory.create({
      category,
      name: name.trim(),
      slug: finalSlug,
      description: description ? description.trim() : '',
      status
    });

    // Write Audit Log
    await AuditLog.create({
      adminId: req.admin?._id || null,
      adminEmail: req.admin?.email || 'System',
      adminName: req.admin?.name || 'System',
      adminRole: req.admin?.role || 'SYSTEM',
      action: 'SUBCATEGORY_CREATED',
      details: `Subcategory '${subcategory.name}' created under Category '${parentCategory.name}'.`,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent']
    });

    return res.status(201).json(subcategory);
  } catch (error) {
    next(error);
  }
};

// Get all Subcategories
export const getSubcategories = async (req, res, next) => {
  try {
    const { search, category, status, sortBy = 'newest', page = 1, limit = 20, showDeleted } = req.query;

    const query = {};

    if (showDeleted === 'true' || status === 'Deleted') {
      if (!req.admin) {
        return res.status(401).json({
          success: false,
          message: 'Unauthorized: Authentication required to view archived or deleted subcategories.'
        });
      }
      if (req.admin?.role !== 'SUPER_ADMIN') {
        return res.status(403).json({
          success: false,
          message: 'Access denied: Only SUPER_ADMIN can view archived/deleted subcategories.'
        });
      }
      query.isDeleted = true;
    } else {
      query.isDeleted = false;
    }

    if (search && search.trim()) {
      query.name = new RegExp(search.trim(), 'i');
    }

    if (category) {
      query.category = category;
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

    const total = await Subcategory.countDocuments(query);
    const subcategories = await Subcategory.find(query)
      .populate('category', 'name slug')
      .populate('deletedBy', 'name email role')
      .sort(sortOption)
      .skip(skip)
      .limit(limitNum);

    const transformedSubcategories = subcategories.map(sub => {
      const subObj = sub.toObject();
      if (subObj.isDeleted) {
        if (!subObj.deletedBy) {
          subObj.deletedBy = null;
          // Determine if deletedBy was actually an ID or null
          const rawDeletedBy = sub.get('deletedBy');
          subObj.deletedByName = rawDeletedBy ? "Unknown" : "System";
        } else {
          subObj.deletedByName = subObj.deletedBy.name || "Unknown";
        }
      }
      return subObj;
    });

    const pages = Math.ceil(total / limitNum);

    return res.status(200).json({
      success: true,
      subcategories: transformedSubcategories,
      total,
      pages,
      currentPage: parseInt(page),
      message: 'Subcategories fetched successfully.'
    });
  } catch (error) {
    next(error);
  }
};

// Get single Subcategory by ID
export const getSubcategoryById = async (req, res, next) => {
  try {
    const subcategory = await Subcategory.findOne({ _id: req.params.id, isDeleted: false })
      .populate('category', 'name slug');
    if (!subcategory) {
      return res.status(404).json({ message: 'Subcategory not found.' });
    }
    return res.status(200).json(subcategory);
  } catch (error) {
    next(error);
  }
};

// Update Subcategory
export const updateSubcategory = async (req, res, next) => {
  try {
    if (!req.admin) {
      return res.status(401).json({ success: false, message: 'Unauthorized. Session is missing or invalid.' });
    }
    const { id } = req.params;
    const { category, name, slug, description, status } = req.body;

    const subcategory = await Subcategory.findOne({ _id: id, isDeleted: false });
    if (!subcategory) {
      return res.status(404).json({ message: 'Subcategory not found.' });
    }

    if (category) {
      const parentCategory = await Category.findOne({ _id: category, isDeleted: false });
      if (!parentCategory) {
        return res.status(400).json({ message: 'Parent category does not exist.' });
      }
      subcategory.category = category;
    }

    if (name && name.trim() && name.trim() !== subcategory.name) {
      const duplicate = await Subcategory.findOne({ name: name.trim(), _id: { $ne: id }, isDeleted: false });
      if (duplicate) {
        return res.status(400).json({ message: 'Subcategory with this name already exists.' });
      }
      subcategory.name = name.trim();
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
      const existingSlug = await Subcategory.findOne({ slug: finalSlug, _id: { $ne: id }, isDeleted: false });
      if (existingSlug) {
        return res.status(400).json({ message: 'This slug already exists. Please choose a unique slug.' });
      }
      subcategory.slug = finalSlug;
    } else if (name && name.trim() && name.trim() !== subcategory.name) {
      subcategory.slug = await generateSubcategorySlug(name, id);
    }

    if (description !== undefined) {
      subcategory.description = description.trim();
    }
    if (status !== undefined) {
      subcategory.status = status;
    }

    await subcategory.save();

    // Write Audit Log
    await AuditLog.create({
      adminId: req.admin?._id || null,
      adminEmail: req.admin?.email || 'System',
      adminName: req.admin?.name || 'System',
      adminRole: req.admin?.role || 'SYSTEM',
      action: 'SUBCATEGORY_UPDATED',
      details: `Subcategory '${subcategory.name}' details updated.`,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent']
    });

    return res.status(200).json(subcategory);
  } catch (error) {
    next(error);
  }
};

// Soft delete Subcategory
export const deleteSubcategory = async (req, res, next) => {
  try {
    if (!req.admin) {
      return res.status(401).json({ success: false, message: 'Unauthorized. Session is missing or invalid.' });
    }
    const { id } = req.params;
    const subcategory = await Subcategory.findOne({ _id: id, isDeleted: false });
    if (!subcategory) {
      return res.status(404).json({ message: 'Subcategory not found.' });
    }

    subcategory.isDeleted = true;
    subcategory.status = 'Inactive';
    subcategory.deletedAt = new Date();
    subcategory.deletedBy = req.admin?._id || null;
    await subcategory.save();

    // Write Audit Log
    await AuditLog.create({
      adminId: req.admin?._id || null,
      adminEmail: req.admin?.email || 'System',
      adminName: req.admin?.name || 'System',
      adminRole: req.admin?.role || 'SYSTEM',
      action: 'SUBCATEGORY_DELETED',
      details: `Subcategory '${subcategory.name}' soft deleted.`,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent']
    });

    return res.status(200).json({ message: 'Subcategory successfully soft deleted.' });
  } catch (error) {
    next(error);
  }
};

// Restore Subcategory (SUPER_ADMIN only)
export const restoreSubcategory = async (req, res, next) => {
  try {
    if (!req.admin) {
      return res.status(401).json({ success: false, message: 'Unauthorized. Session is missing or invalid.' });
    }
    const { id } = req.params;
    const subcategory = await Subcategory.findOne({ _id: id, isDeleted: true });
    if (!subcategory) {
      return res.status(404).json({ message: 'Soft-deleted Subcategory not found.' });
    }

    subcategory.isDeleted = false;
    subcategory.deletedAt = null;
    subcategory.deletedBy = null;
    subcategory.status = 'Active';
    await subcategory.save();

    // Write Audit Log
    await AuditLog.create({
      adminId: req.admin?._id || null,
      adminEmail: req.admin?.email || 'System',
      adminName: req.admin?.name || 'System',
      adminRole: req.admin?.role || 'SYSTEM',
      action: 'SUBCATEGORY_RESTORED',
      details: `Subcategory '${subcategory.name}' restored.`,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent']
    });

    return res.status(200).json(subcategory);
  } catch (error) {
    next(error);
  }
};

// Permanent Delete Subcategory (SUPER_ADMIN only)
export const permanentDeleteSubcategory = async (req, res, next) => {
  try {
    if (!req.admin) {
      return res.status(401).json({ success: false, message: 'Unauthorized. Session is missing or invalid.' });
    }
    const { id } = req.params;
    const subcategory = await Subcategory.findOne({ _id: id });
    if (!subcategory) {
      return res.status(404).json({ message: 'Subcategory not found.' });
    }

    await Subcategory.findByIdAndDelete(id);

    // Write Audit Log
    await AuditLog.create({
      adminId: req.admin?._id || null,
      adminEmail: req.admin?.email || 'System',
      adminName: req.admin?.name || 'System',
      adminRole: req.admin?.role || 'SYSTEM',
      action: 'SUBCATEGORY_PERMANENTLY_DELETED',
      details: `Subcategory '${subcategory.name}' permanently deleted.`,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent']
    });

    return res.status(200).json({ message: 'Subcategory permanently deleted from system.' });
  } catch (error) {
    next(error);
  }
};
