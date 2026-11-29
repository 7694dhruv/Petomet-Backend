import mongoose from 'mongoose';
import Blog from '../models/Blog.js';
import AuditLog from '../models/AuditLog.js';

// Helper to generate unique slug
const generateUniqueSlug = async (title, currentId = null) => {
  let slug = title
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')       // Replace spaces with -
    .replace(/[^\w\-]+/g, '')   // Remove all non-word chars except -
    .replace(/\-\-+/g, '-')     // Replace multiple - with single -
    .replace(/^-+/, '')         // Trim - from start
    .replace(/-+$/, '');        // Trim - from end

  if (!slug) {
    slug = 'untitled';
  }

  let uniqueSlug = slug;
  let counter = 1;

  while (true) {
    const query = { slug: uniqueSlug, isDeleted: { $ne: true } };
    if (currentId) {
      query._id = { $ne: currentId };
    }
    const existing = await Blog.findOne(query);
    if (!existing) {
      break;
    }
    uniqueSlug = `${slug}-${counter}`;
    counter++;
  }
  return uniqueSlug;
};

// Create a new blog
export const createBlog = async (req, res, next) => {
  try {
    const {
      title,
      slug,
      shortDescription,
      content,
      category,
      tags,
      seoTitle,
      seoDescription,
      gradientId = 'grad-blue',
      status = 'Draft',
      isFeatured = false
    } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ message: 'Title is required.' });
    }
    if (!shortDescription || !shortDescription.trim()) {
      return res.status(400).json({ message: 'Short description is required.' });
    }
    if (!content || !content.trim()) {
      return res.status(400).json({ message: 'Content is required.' });
    }
    if (!category || !category.trim()) {
      return res.status(400).json({ message: 'Category is required.' });
    }

    // Process Tags
    let tagList = [];
    if (tags) {
      if (typeof tags === 'string') {
        try {
          tagList = JSON.parse(tags);
        } catch (e) {
          tagList = tags.split(',').map(t => t.trim()).filter(Boolean);
        }
      } else if (Array.isArray(tags)) {
        tagList = tags;
      }
    }

    let finalSlug = slug;
    if (finalSlug && typeof finalSlug === 'string') {
      finalSlug = finalSlug.trim().toLowerCase();
    }
    if (!finalSlug) {
      finalSlug = await generateUniqueSlug(title);
    } else {
      const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
      if (!slugRegex.test(finalSlug)) {
        return res.status(400).json({ message: 'Slug must contain only lowercase letters, numbers, and hyphens, and cannot start or end with a hyphen or contain consecutive hyphens.' });
      }
      const existingSlug = await Blog.findOne({ slug: finalSlug, isDeleted: false });
      if (existingSlug) {
        return res.status(400).json({ message: 'This slug already exists. Please choose a unique slug.' });
      }
    }

    // Process uploaded files
    let featuredImage = '';
    if (req.files && req.files['featuredImage'] && req.files['featuredImage'][0]) {
      featuredImage = `/uploads/${req.files['featuredImage'][0].filename}`;
    }

    let gallery = [];
    if (req.files && req.files['gallery']) {
      gallery = req.files['gallery'].map(file => `/uploads/${file.filename}`);
    }

    const blogData = {
      title: title.trim(),
      slug: finalSlug,
      shortDescription: shortDescription.trim(),
      content,
      featuredImage,
      gallery,
      category: category.trim(),
      tags: tagList,
      gradientId,
      seoTitle: seoTitle ? seoTitle.trim() : '',
      seoDescription: seoDescription ? seoDescription.trim() : '',
      status,
      isFeatured: String(isFeatured) === 'true',
      createdBy: req.admin._id,
      updatedBy: req.admin._id
    };

    if (status === 'Published') {
      blogData.publishedAt = new Date();
    }

    const blog = await Blog.create(blogData);

    // Write Audit Log
    await AuditLog.create({
      adminId: req.admin._id,
      adminEmail: req.admin.email,
      adminName: req.admin.name,
      action: 'BLOG_CREATED',
      details: `Blog post '${blog.title}' created with status '${blog.status}'.`,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent']
    });

    return res.status(201).json(blog);
  } catch (error) {
    next(error);
  }
};

// Retrieve all blogs (Paginated, filtered, searched, sorted)
export const getBlogs = async (req, res, next) => {
  try {
    const {
      search,
      category,
      status,
      isFeatured,
      sortBy = 'newest',
      page = 1,
      limit = 10
    } = req.query;

    const query = { isDeleted: false };

    // Search filter
    if (search && search.trim()) {
      const searchRegex = new RegExp(search.trim(), 'i');
      query.$or = [
        { title: searchRegex },
        { shortDescription: searchRegex },
        { category: searchRegex },
        { tags: { $in: [searchRegex] } }
      ];
    }

    // Category filter
    if (category && category !== 'All') {
      query.category = category;
    }

    // Status filter
    if (status && status !== 'All') {
      query.status = status;
    }

    // Featured filter
    if (isFeatured !== undefined && isFeatured !== '') {
      query.isFeatured = String(isFeatured) === 'true';
    }

    // Calculate pagination options
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const limitNum = parseInt(limit);

    // Sorting options
    let sortOption = { createdAt: -1 };
    if (sortBy === 'oldest') {
      sortOption = { createdAt: 1 };
    } else if (sortBy === 'title') {
      sortOption = { title: 1 };
    } else if (sortBy === 'newest') {
      sortOption = { createdAt: -1 };
    }

    const total = await Blog.countDocuments(query);
    const blogs = await Blog.find(query)
      .populate('createdBy', 'name email')
      .populate('updatedBy', 'name email')
      .sort(sortOption)
      .skip(skip)
      .limit(limitNum);

    const pages = Math.ceil(total / limitNum);

    return res.status(200).json({
      success: true,
      blogs,
      total,
      pages,
      currentPage: parseInt(page)
    });
  } catch (error) {
    next(error);
  }
};

// Retrieve single blog by ID or Slug
export const getBlogById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const isObjectId = mongoose.Types.ObjectId.isValid(id);
    const query = isObjectId 
      ? { _id: id, isDeleted: false }
      : { slug: id, isDeleted: false };

    const blog = await Blog.findOne(query)
      .populate('createdBy', 'name email')
      .populate('updatedBy', 'name email');

    if (!blog) {
      return res.status(404).json({ message: 'Blog post not found or has been deleted.' });
    }

    return res.status(200).json(blog);
  } catch (error) {
    next(error);
  }
};

// Update an existing blog
export const updateBlog = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      title,
      slug,
      shortDescription,
      content,
      category,
      tags,
      seoTitle,
      seoDescription,
      gradientId,
      status,
      isFeatured
    } = req.body;

    const blog = await Blog.findOne({ _id: id, isDeleted: false });

    if (!blog) {
      return res.status(404).json({ message: 'Blog post not found.' });
    }

    if (title && title.trim() && title.trim() !== blog.title) {
      blog.title = title.trim();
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
      const existingSlug = await Blog.findOne({ slug: finalSlug, _id: { $ne: id }, isDeleted: false });
      if (existingSlug) {
        return res.status(400).json({ message: 'This slug already exists. Please choose a unique slug.' });
      }
      blog.slug = finalSlug;
    } else if (title && title.trim() && title.trim() !== blog.title) {
      blog.slug = await generateUniqueSlug(title, id);
    }

    if (shortDescription !== undefined) {
      blog.shortDescription = shortDescription.trim();
    }
    if (content !== undefined) {
      blog.content = content;
    }
    if (category !== undefined) {
      blog.category = category.trim();
    }
    if (gradientId !== undefined) {
      blog.gradientId = gradientId;
    }

    // Process Tags
    if (tags !== undefined) {
      let tagList = [];
      if (typeof tags === 'string') {
        try {
          tagList = JSON.parse(tags);
        } catch (e) {
          tagList = tags.split(',').map(t => t.trim()).filter(Boolean);
        }
      } else if (Array.isArray(tags)) {
        tagList = tags;
      }
      blog.tags = tagList;
    }

    if (seoTitle !== undefined) {
      blog.seoTitle = seoTitle.trim();
    }
    if (seoDescription !== undefined) {
      blog.seoDescription = seoDescription.trim();
    }

    // Handle single Featured Image upload
    if (req.files && req.files['featuredImage'] && req.files['featuredImage'][0]) {
      blog.featuredImage = `/uploads/${req.files['featuredImage'][0].filename}`;
    } else if (req.body.featuredImage === '') {
      // Clear featured image if explicitly requested
      blog.featuredImage = '';
    }

    // Handle Gallery images updating
    let existingGallery = blog.gallery;
    if (req.body.existingGallery !== undefined) {
      try {
        existingGallery = typeof req.body.existingGallery === 'string'
          ? JSON.parse(req.body.existingGallery)
          : req.body.existingGallery;
      } catch (e) {
        // Leave as is
      }
    }

    let uploadedGallery = [];
    if (req.files && req.files['gallery']) {
      uploadedGallery = req.files['gallery'].map(file => `/uploads/${file.filename}`);
    }

    blog.gallery = [...existingGallery, ...uploadedGallery];

    // Status check & logs
    let auditAction = 'BLOG_UPDATED';
    let auditDetails = `Blog post '${blog.title}' details updated.`;

    if (status !== undefined && status !== blog.status) {
      if (status === 'Published') {
        blog.publishedAt = new Date();
        auditAction = 'BLOG_PUBLISHED';
        auditDetails = `Blog post '${blog.title}' published.`;
      } else if (status === 'Draft' && blog.status === 'Published') {
        auditAction = 'BLOG_UNPUBLISHED';
        auditDetails = `Blog post '${blog.title}' unpublished (returned to Draft).`;
      } else {
        auditAction = 'BLOG_STATUS_CHANGED';
        auditDetails = `Blog status updated from '${blog.status}' to '${status}'.`;
      }
      blog.status = status;
    }

    if (isFeatured !== undefined) {
      blog.isFeatured = String(isFeatured) === 'true';
    }

    blog.updatedBy = req.admin._id;
    await blog.save();

    // Write Audit Log
    await AuditLog.create({
      adminId: req.admin._id,
      adminEmail: req.admin.email,
      adminName: req.admin.name,
      action: auditAction,
      details: auditDetails,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent']
    });

    const populated = await Blog.findById(blog._id)
      .populate('createdBy', 'name email')
      .populate('updatedBy', 'name email');

    return res.status(200).json(populated);
  } catch (error) {
    next(error);
  }
};

// Soft delete a blog
export const deleteBlog = async (req, res, next) => {
  try {
    const { id } = req.params;
    const blog = await Blog.findOne({ _id: id, isDeleted: false });

    if (!blog) {
      return res.status(404).json({ message: 'Blog post not found or already deleted.' });
    }

    blog.isDeleted = true;
    blog.status = 'Draft'; // Revert to draft status automatically upon soft delete
    blog.updatedBy = req.admin._id;
    await blog.save();

    // Write Audit Log
    await AuditLog.create({
      adminId: req.admin._id,
      adminEmail: req.admin.email,
      adminName: req.admin.name,
      action: 'BLOG_DELETED',
      details: `Blog post '${blog.title}' soft-deleted.`,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent']
    });

    return res.status(200).json({ message: 'Blog post successfully soft deleted.' });
  } catch (error) {
    next(error);
  }
};
