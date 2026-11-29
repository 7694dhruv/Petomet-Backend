import mongoose from 'mongoose';
import Product from '../models/Product.js';
import AuditLog from '../models/AuditLog.js';
import Inventory from '../models/Inventory.js';
import UserActivity from '../models/UserActivity.js';
import jwt from 'jsonwebtoken';

// Helper to generate unique slug for products
const generateProductSlug = async (name, currentId = null) => {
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
    slug = 'unnamed-product';
  }

  let uniqueSlug = slug;
  let counter = 1;

  while (true) {
    const query = { slug: uniqueSlug, isDeleted: { $ne: true } };
    if (currentId) {
      query._id = { $ne: currentId };
    }
    const existing = await Product.findOne(query);
    if (!existing) {
      break;
    }
    uniqueSlug = `${slug}-${counter}`;
    counter++;
  }
  return uniqueSlug;
};

// Create Product (SUPER_ADMIN only)
export const createProduct = async (req, res, next) => {
  try {
    const {
      name,
      slug,
      shortDescription,
      fullDescription,
      SKU,
      category,
      subcategory,
      brand,
      price,
      discountPercentage = 0,
      gstPercentage,
      stock = 0,
      status = 'Active',
      isFeatured = false,
      isBestSeller = false,
      isTrending = false,
      seoTitle = '',
      seoDescription = '',
      tags,
      shippingWeight = '',
      itemDimensions = 'N/A',
      materialsUsed = 'Industrial Grade Components',
      warranty = '',
      delivery = '',
      returns = '',
      checkout = '',
      isBulkOrderAvailable,
      minimumBulkQuantity,
      bulkPrice,
      contactSalesRequired,
      allowQuoteRequest,
      bulkOrderNote,
      isQuantityPricingEnabled,
      quantityPricing
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Product name is required.' });
    }
    if (!SKU || !SKU.trim()) {
      return res.status(400).json({ message: 'SKU is required.' });
    }
    if (!category) {
      return res.status(400).json({ message: 'Category is required.' });
    }
    // if (!subcategory) {
    //   return res.status(400).json({ message: 'Subcategory is required.' });
    // }
    if (price === undefined || price === null || isNaN(price)) {
      return res.status(400).json({ message: 'Product Price (MRP) must be a valid number.' });
    }
    if (gstPercentage === undefined || gstPercentage === null || ![5, 12, 18].includes(parseInt(gstPercentage))) {
      return res.status(400).json({ message: 'GST percentage is required and must be 5, 12, or 18.' });
    }

    // Check duplicate SKU
    const duplicateSKU = await Product.findOne({ SKU: SKU.trim().toUpperCase(), isDeleted: false });
    if (duplicateSKU) {
      return res.status(400).json({ message: `Product with SKU "${SKU.trim().toUpperCase()}" already exists.` });
    }

    // Check duplicate Name
    const duplicateName = await Product.findOne({ name: name.trim(), isDeleted: false });
    if (duplicateName) {
      return res.status(400).json({ message: 'Product with this name already exists.' });
    }

    let finalSlug = slug;
    if (finalSlug && typeof finalSlug === 'string') {
      finalSlug = finalSlug.trim().toLowerCase();
    }
    if (!finalSlug) {
      finalSlug = await generateProductSlug(name);
    } else {
      const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
      if (!slugRegex.test(finalSlug)) {
        return res.status(400).json({ message: 'Slug must contain only lowercase letters, numbers, and hyphens, and cannot start or end with a hyphen or contain consecutive hyphens.' });
      }
      const existingSlug = await Product.findOne({ slug: finalSlug, isDeleted: false });
      if (existingSlug) {
        return res.status(400).json({ message: 'This slug already exists. Please choose a unique slug.' });
      }
    }

    // Process files
    let featuredImage = '';
    if (req.files && req.files['featuredImage'] && req.files['featuredImage'][0]) {
      featuredImage = `/uploads/${req.files['featuredImage'][0].filename}`;
    } else if (req.body.featuredImage) {
      // Image URL
      featuredImage = req.body.featuredImage.trim();
    }

    let gallery = [];

    // Uploaded gallery images
    if (req.files && req.files['gallery']) {
      gallery = req.files['gallery'].map(
        file => `/uploads/${file.filename}`
      );
    }

    // Gallery image URLs
    if (req.body.existingGallery) {
      try {
        const urls = JSON.parse(req.body.existingGallery);

        if (Array.isArray(urls)) {
          gallery = [...gallery, ...urls];
        }
      } catch (err) {
        console.error("Gallery URL Parse Error:", err);
      }
    }

    // Process tags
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

    // Process quantityPricing
    let parsedQuantityPricing = [];
    if (quantityPricing) {
      if (typeof quantityPricing === 'string') {
        try {
          parsedQuantityPricing = JSON.parse(quantityPricing);
        } catch (e) {
          parsedQuantityPricing = [];
        }
      } else if (Array.isArray(quantityPricing)) {
        parsedQuantityPricing = quantityPricing;
      }
    }
    parsedQuantityPricing = parsedQuantityPricing.map(tier => ({
      minimumQuantity: parseInt(tier.minimumQuantity) || 0,
      discountType: tier.discountType,
      discountValue: parseFloat(tier.discountValue) || 0,
      finalPrice: parseFloat(tier.finalPrice) || 0
    }));

    const productData = {
      name: name.trim(),
      slug: finalSlug,
      shortDescription: shortDescription ? shortDescription.trim() : '',
      fullDescription: fullDescription ? fullDescription.trim() : '',
      SKU: SKU.trim().toUpperCase(),
      category,
      subcategory: subcategory || undefined,
      brand: brand || undefined,
      price: parseFloat(price),
      discountPercentage: parseFloat(discountPercentage),
      gstPercentage: parseInt(gstPercentage),
      stock: parseInt(stock),
      featuredImage,
      gallery,
      status,
      isFeatured: String(isFeatured) === 'true',
      isBestSeller: String(isBestSeller) === 'true',
      isTrending: String(isTrending) === 'true',
      seoTitle: seoTitle ? seoTitle.trim() : '',
      seoDescription: seoDescription ? seoDescription.trim() : '',
      tags: tagList,
      shippingWeight: shippingWeight.trim(),
      itemDimensions: itemDimensions.trim(),
      materialsUsed: materialsUsed.trim(),
      warranty: warranty.trim(),
      delivery: delivery.trim(),
      returns: returns.trim(),
      checkout: checkout.trim(),
      isBulkOrderAvailable: String(isBulkOrderAvailable) === 'true',
      minimumBulkQuantity: minimumBulkQuantity ? parseInt(minimumBulkQuantity) : 0,
      bulkPrice: (bulkPrice !== '' && bulkPrice !== null && bulkPrice !== undefined) ? parseFloat(bulkPrice) : undefined,
      contactSalesRequired: String(contactSalesRequired) === 'true',
      allowQuoteRequest: allowQuoteRequest !== undefined ? String(allowQuoteRequest) === 'true' : true,
      bulkOrderNote: bulkOrderNote ? bulkOrderNote.trim() : '',
      isQuantityPricingEnabled: String(isQuantityPricingEnabled) === 'true',
      quantityPricing: parsedQuantityPricing,
      createdBy: req.admin._id,
      updatedBy: req.admin._id
    };

    const product = await Product.create(productData);

    // Track stock movement for product creation
    await Inventory.create({
      productId: product._id,
      sku: product.SKU,
      previousStock: 0,
      currentStock: product.stock,
      quantityChanged: product.stock,
      movementType: 'PRODUCT_CREATED',
      reason: 'Initial stock set during product creation.',
      updatedBy: req.admin._id
    });

    // Write Audit Log
    await AuditLog.create({
      adminId: req.admin._id,
      adminEmail: req.admin.email,
      adminName: req.admin.name,
      adminRole: req.admin.role,
      action: 'PRODUCT_CREATED',
      actionType: 'Product Created',
      productId: product._id,
      productName: product.name,
      details: `Product '${product.name}' (SKU: ${product.SKU}) created.`,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent']
    });

    return res.status(201).json(product);
  } catch (error) {
    next(error);
  }
};

// Retrieve Products (Paginated, Searchable, Filterable, Sortable)
export const getProducts = async (req, res, next) => {
  try {
    const {
      search,
      category,
      subcategory,
      status,
      gstPercentage,
      brand,
      availability,
      minPrice,
      maxPrice,
      rating,
      discount,
      sortBy = 'newest',
      page = 1,
      limit = 10,
      showDeleted
    } = req.query;

    // Check if caller is Admin (statelessly)
    let isAdmin = false;
    let token;
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }
    if (token) {
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        if (decoded.role === 'ADMIN' || decoded.role === 'SUPER_ADMIN') {
          isAdmin = true;
        }
      } catch (err) { }
    }

    const query = {};

    if (!isAdmin) {
      query.isDeleted = false;
      query.status = { $in: ['Active', 'Out of Stock'] };
    } else {
      if (showDeleted === 'true' || status === 'Deleted') {
        if (req.admin && req.admin.role !== 'SUPER_ADMIN') {
          return res.status(403).json({ message: 'Access denied: Only SUPER_ADMIN can view deleted products.' });
        }
        query.isDeleted = true;
      } else {
        query.isDeleted = false;
      }
    }

    // Search query mapping (Name or SKU)
    if (search && search.trim()) {
      const searchRegex = new RegExp(search.trim(), 'i');
      query.$or = [
        { name: searchRegex },
        { SKU: searchRegex }
      ];
    }

    // Category Filter (support ObjectIds or string slugs)
    if (category && category !== 'all' && category !== 'All') {
      if (mongoose.Types.ObjectId.isValid(category)) {
        query.category = category;
      } else {
        const categoryDoc = await mongoose.model('Category').findOne({ slug: category.toLowerCase() });
        if (categoryDoc) {
          query.category = categoryDoc._id;
        } else {
          return res.status(200).json({ products: [], total: 0, pages: 0, currentPage: parseInt(page) });
        }
      }
    }

    // Subcategory Filter
    if (subcategory && subcategory !== 'all' && subcategory !== 'All') {
      if (mongoose.Types.ObjectId.isValid(subcategory)) {
        query.subcategory = subcategory;
      } else {
        const subcategoryDoc = await mongoose.model('Subcategory').findOne({
          $or: [
            { slug: subcategory.toLowerCase() },
            { name: subcategory }
          ]
        });
        if (subcategoryDoc) {
          query.subcategory = subcategoryDoc._id;
        } else {
          return res.status(200).json({ products: [], total: 0, pages: 0, currentPage: parseInt(page) });
        }
      }
    }

    // Brand Filter
    if (brand && brand !== 'all' && brand !== 'All') {
      const brandsArray = brand.split(',').map(b => b.trim());
      const validObjectIds = [];
      const brandNames = [];

      brandsArray.forEach(b => {
        if (mongoose.Types.ObjectId.isValid(b)) {
          validObjectIds.push(new mongoose.Types.ObjectId(b));
        } else {
          brandNames.push(b);
        }
      });

      const brandIds = [...validObjectIds];
      if (brandNames.length > 0) {
        const brandSlugs = brandNames.map(n => n.toLowerCase().replace(/ /g, '-').replace(/[^\w\-]+/g, ''));
        const foundBrands = await mongoose.model('Brand').find({
          $or: [
            { name: { $in: brandNames } },
            { slug: { $in: brandSlugs } }
          ]
        });
        foundBrands.forEach(b => brandIds.push(b._id));
      }

      if (brandIds.length > 0) {
        query.brand = { $in: brandIds };
      } else {
        return res.status(200).json({ products: [], total: 0, pages: 0, currentPage: parseInt(page) });
      }
    }

    // Availability Filter
    if (availability && availability !== 'all' && availability !== 'All') {
      const availabilities = availability.split(',').map(a => a.trim().toUpperCase());
      const conditions = [];

      availabilities.forEach(a => {
        if (a === 'IN STOCK') {
          conditions.push({ stock: { $gt: 5 }, status: { $ne: 'Inactive' } });
        } else if (a === 'LOW STOCK') {
          conditions.push({ stock: { $gt: 0, $lte: 5 }, status: { $ne: 'Inactive' } });
        } else if (a === 'OUT OF STOCK') {
          conditions.push({ $or: [{ stock: 0 }, { status: 'Inactive' }] });
        } else if (a === 'PRE ORDER') {
          conditions.push({ status: 'Pre-Order' });
        }
      });

      if (conditions.length > 0) {
        query.$and = query.$and || [];
        query.$and.push({ $or: conditions });
      }
    }

    // Status Filter (Only applied if caller is admin)
    if (isAdmin) {
      if (status && status !== 'All' && status !== 'Deleted') {
        query.status = status;
      }
    }

    // GST Filter (comma-separated or single)
    if (gstPercentage && gstPercentage !== 'All') {
      const gstValues = gstPercentage.split(',').map(Number);
      query.gstPercentage = { $in: gstValues };
    }

    // Price range
    if (minPrice || maxPrice) {
      query.sellingPrice = {};
      if (minPrice) query.sellingPrice.$gte = parseFloat(minPrice);
      if (maxPrice) query.sellingPrice.$lte = parseFloat(maxPrice);
    }

    // Rating
    if (rating && parseFloat(rating) > 0) {
      query.rating = { $gte: parseFloat(rating) };
    }

    // Discount
    if (discount === 'true') {
      query.discountPercentage = { $gt: 0 };
    }

    // Pagination calculations
    const limitNum = parseInt(limit);
    const skip = (parseInt(page) - 1) * limitNum;

    // Sorting
    let sortOption = { createdAt: -1 };
    if (sortBy === 'oldest') {
      sortOption = { createdAt: 1 };
    } else if (sortBy === 'name') {
      sortOption = { name: 1 };
    } else if (sortBy === 'price_asc' || sortBy === 'price-low') {
      sortOption = { sellingPrice: 1 };
    } else if (sortBy === 'price_desc' || sortBy === 'price-high') {
      sortOption = { sellingPrice: -1 };
    } else if (sortBy === 'rating' || sortBy === 'highest-rated') {
      sortOption = { rating: -1 };
    } else if (sortBy === 'newest') {
      sortOption = { createdAt: -1 };
    } else if (sortBy === 'best-selling') {
      sortOption = { stock: 1 }; // fallback or custom logic
    }

    const total = await Product.countDocuments(query);
    const products = await Product.find(query)
      .populate('category', 'name slug')
      .populate('subcategory', 'name slug')
      .populate('brand', 'name slug logo')
      .populate('createdBy', 'name email')
      .populate('updatedBy', 'name email')
      .populate('deletedBy', 'name email')
      .sort(sortOption)
      .skip(skip)
      .limit(limitNum);

    const pages = Math.ceil(total / limitNum);

    // Compute dynamic filter counts for active products
    const allActive = await Product.find({ isDeleted: false, status: 'Active' })
      .populate('category', 'slug')
      .populate('subcategory', 'name')
      .populate('brand', 'name');

    const counts = {
      categories: {},
      subcategories: {},
      gst: { 5: 0, 12: 0, 18: 0, 28: 0 },
      brands: {},
      availability: { 'IN STOCK': 0, 'LOW STOCK': 0, 'PRE ORDER': 0, 'OUT OF STOCK': 0 },
      discounted: 0
    };

    allActive.forEach(p => {
      const catSlug = p.category ? p.category.slug : 'general';
      counts.categories[catSlug] = (counts.categories[catSlug] || 0) + 1;

      const subName = p.subcategory ? p.subcategory.name : 'General';
      counts.subcategories[subName] = (counts.subcategories[subName] || 0) + 1;

      if (p.gstPercentage) {
        counts.gst[p.gstPercentage] = (counts.gst[p.gstPercentage] || 0) + 1;
      }

      const brandName = p.brand ? p.brand.name : 'Solyug Energy';
      counts.brands[brandName] = (counts.brands[brandName] || 0) + 1;

      let statusLabel = 'IN STOCK';
      if (p.status === 'Pre-Order') statusLabel = 'PRE ORDER';
      else if (p.stock === 0) statusLabel = 'OUT OF STOCK';
      else if (p.stock <= 5) statusLabel = 'LOW STOCK';
      else if (p.status === 'Inactive') statusLabel = 'OUT OF STOCK';

      counts.availability[statusLabel] = (counts.availability[statusLabel] || 0) + 1;

      if (p.discountPercentage > 0) {
        counts.discounted++;
      }
    });

    const allCount = await Product.countDocuments({ isDeleted: false });

    return res.status(200).json({
      success: true,
      products,
      total,
      pages,
      currentPage: parseInt(page),
      counts,
      totalCount: allCount,
      pagination: {
        currentPage: parseInt(page),
        totalPages: pages,
        totalProducts: total,
        hasNextPage: parseInt(page) < pages,
        hasPrevPage: parseInt(page) > 1
      }
    });
  } catch (error) {
    next(error);
  }
};

// Retrieve single Product by ID or Slug/SKU
export const getProductById = async (req, res, next) => {
  try {
    const idOrSlug = req.params.id;
    let query = {};

    if (mongoose.Types.ObjectId.isValid(idOrSlug)) {
      query._id = idOrSlug;
    } else {
      const cleanParam = idOrSlug.toLowerCase();
      query.$or = [
        { slug: cleanParam },
        { SKU: cleanParam.toUpperCase() }
      ];
    }

    const product = await Product.findOne(query)
      .populate('category', 'name slug')
      .populate('subcategory', 'name slug')
      .populate('createdBy', 'name email')
      .populate('updatedBy', 'name email')
      .populate('deletedBy', 'name email');

    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }

    // Check if caller is Admin (statelessly)
    let isAdmin = false;
    let token;
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }
    if (token) {
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        if (decoded.role === 'ADMIN' || decoded.role === 'SUPER_ADMIN') {
          isAdmin = true;
        }
      } catch (err) { }
    }

    if (!isAdmin) {
      if (product.isDeleted || product.status === 'Inactive') {
        return res.status(404).json({ message: 'Product not found.' });
      }
    } else {
      if (product.isDeleted) {
        if (!req.admin || req.admin.role !== 'SUPER_ADMIN') {
          return res.status(403).json({ message: 'Access denied: Only SUPER_ADMIN can view deleted products.' });
        }
      }
    }

    return res.status(200).json(product);
  } catch (error) {
    next(error);
  }
};

// Retrieve related products
export const getRelatedProducts = async (req, res, next) => {
  try {
    const { id } = req.params;
    let query = {};

    if (mongoose.Types.ObjectId.isValid(id)) {
      query._id = id;
    } else {
      const cleanParam = id.toLowerCase();
      query.$or = [
        { slug: cleanParam },
        { SKU: cleanParam.toUpperCase() }
      ];
    }

    const currentProduct = await Product.findOne(query);
    if (!currentProduct) {
      return res.status(404).json({ message: 'Product not found.' });
    }

    // Check if caller is Admin (statelessly)
    let isAdmin = false;
    let token;
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }
    if (token) {
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        if (decoded.role === 'ADMIN' || decoded.role === 'SUPER_ADMIN') {
          isAdmin = true;
        }
      } catch (err) { }
    }

    if (!isAdmin) {
      if (currentProduct.isDeleted || currentProduct.status === 'Inactive') {
        return res.status(404).json({ message: 'Product not found.' });
      }
    }

    const relatedProducts = await Product.find({
      _id: { $ne: currentProduct._id },
      isDeleted: false,
      status: { $in: ['Active', 'Out of Stock'] },
      $or: [
        { subcategory: currentProduct.subcategory },
        { category: currentProduct.category }
      ]
    })
      .populate('category', 'name slug')
      .populate('subcategory', 'name slug')
      .limit(8);

    return res.status(200).json({ success: true, products: relatedProducts });
  } catch (error) {
    next(error);
  }
};

// Retrieve customer's recently viewed products from UserActivity log
export const getRecentlyViewedProducts = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const activities = await UserActivity.find({
      userId,
      action: 'PRODUCT_VIEW',
      productId: { $ne: null }
    })
      .sort({ createdAt: -1 })
      .limit(30);

    const productIds = [];
    activities.forEach(act => {
      const pIdStr = act.productId.toString();
      if (!productIds.includes(pIdStr)) {
        productIds.push(pIdStr);
      }
    });

    const products = await Product.find({
      _id: { $in: productIds },
      isDeleted: false,
      status: { $in: ['Active', 'Out of Stock'] }
    })
      .populate('category', 'name slug')
      .populate('subcategory', 'name slug');

    const sortedProducts = productIds
      .map(id => products.find(p => p._id.toString() === id))
      .filter(Boolean)
      .slice(0, 8);

    return res.status(200).json({ success: true, products: sortedProducts });
  } catch (error) {
    next(error);
  }
};


// Update Product
export const updateProduct = async (req, res, next) => {
  try {
    const { id } = req.params;
    const product = await Product.findOne({ _id: id, isDeleted: false });

    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }

    const previousStock = product.stock || 0;

    const {
      name,
      slug,
      shortDescription,
      fullDescription,
      SKU,
      category,
      subcategory,
      brand,
      price,
      discountPercentage,
      discountedPrice,
      gstPercentage,
      stock,
      status,
      isFeatured,
      isBestSeller,
      isTrending,
      seoTitle,
      seoDescription,
      tags,
      shippingWeight,
      itemDimensions,
      materialsUsed,
      warranty,
      delivery,
      returns,
      checkout,
      isBulkOrderAvailable,
      minimumBulkQuantity,
      bulkPrice,
      contactSalesRequired,
      allowQuoteRequest,
      bulkOrderNote,
      isQuantityPricingEnabled,
      quantityPricing
    } = req.body;

    // Enforce role checks: Standard ADMIN cannot edit status or featured settings
    if (req.admin.role !== 'SUPER_ADMIN') {
      if (status !== undefined && status !== product.status) {
        return res.status(403).json({
          message: 'Access denied: Only SUPER_ADMIN users can change product status.'
        });
      }
      if (isFeatured !== undefined && String(isFeatured) === 'true' && !product.isFeatured) {
        return res.status(403).json({
          message: 'Access denied: Only SUPER_ADMIN users can toggle featured settings.'
        });
      }
    }

    if (name && name.trim() && name.trim() !== product.name) {
      const duplicate = await Product.findOne({ name: name.trim(), _id: { $ne: id }, isDeleted: false });
      if (duplicate) {
        return res.status(400).json({ message: 'Product with this name already exists.' });
      }
      product.name = name.trim();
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
      const existingSlug = await Product.findOne({ slug: finalSlug, _id: { $ne: id }, isDeleted: false });
      if (existingSlug) {
        return res.status(400).json({ message: 'This slug already exists. Please choose a unique slug.' });
      }
      product.slug = finalSlug;
    } else if (name && name.trim() && name.trim() !== product.name) {
      product.slug = await generateProductSlug(name, id);
    }

    // SKU change check
    if (SKU && SKU.trim() && SKU.trim().toUpperCase() !== product.SKU) {
      const duplicateSKU = await Product.findOne({ SKU: SKU.trim().toUpperCase(), _id: { $ne: id }, isDeleted: false });
      if (duplicateSKU) {
        return res.status(400).json({ message: `Product with SKU "${SKU.trim().toUpperCase()}" already exists.` });
      }
      product.SKU = SKU.trim().toUpperCase();
    }

    if (shortDescription !== undefined) product.shortDescription = shortDescription.trim();
    if (fullDescription !== undefined) product.fullDescription = fullDescription.trim();
    if (category !== undefined) product.category = category;
    if (subcategory !== undefined) product.subcategory = subcategory || undefined;
    if (brand !== undefined) product.brand = brand || undefined;
    if (price !== undefined) product.price = parseFloat(price);
    if (discountPercentage !== undefined) product.discountPercentage = parseFloat(discountPercentage);
    if (gstPercentage !== undefined) product.gstPercentage = parseInt(gstPercentage);
    if (stock !== undefined) product.stock = parseInt(stock);
    if (seoTitle !== undefined) product.seoTitle = seoTitle.trim();
    if (seoDescription !== undefined) product.seoDescription = seoDescription.trim();
    if (shippingWeight !== undefined) product.shippingWeight = shippingWeight.trim();
    if (itemDimensions !== undefined) product.itemDimensions = itemDimensions.trim();
    if (materialsUsed !== undefined) product.materialsUsed = materialsUsed.trim();
    if (warranty !== undefined) product.warranty = warranty.trim();
    if (delivery !== undefined) product.delivery = delivery.trim();
    if (returns !== undefined) product.returns = returns.trim();
    if (checkout !== undefined) product.checkout = checkout.trim();

    if (isBulkOrderAvailable !== undefined) product.isBulkOrderAvailable = String(isBulkOrderAvailable) === 'true';
    if (minimumBulkQuantity !== undefined) product.minimumBulkQuantity = parseInt(minimumBulkQuantity) || 0;
    if (bulkPrice !== undefined) product.bulkPrice = (bulkPrice !== '' && bulkPrice !== null && bulkPrice !== undefined) ? parseFloat(bulkPrice) : undefined;
    if (contactSalesRequired !== undefined) product.contactSalesRequired = String(contactSalesRequired) === 'true';
    if (allowQuoteRequest !== undefined) product.allowQuoteRequest = String(allowQuoteRequest) === 'true';
    if (bulkOrderNote !== undefined) product.bulkOrderNote = bulkOrderNote.trim();

    if (isQuantityPricingEnabled !== undefined) {
      product.isQuantityPricingEnabled = String(isQuantityPricingEnabled) === 'true';
    }
    if (quantityPricing !== undefined) {
      let parsedQuantityPricing = [];
      if (typeof quantityPricing === 'string') {
        try {
          parsedQuantityPricing = JSON.parse(quantityPricing);
        } catch (e) {
          parsedQuantityPricing = [];
        }
      } else if (Array.isArray(quantityPricing)) {
        parsedQuantityPricing = quantityPricing;
      }
      product.quantityPricing = parsedQuantityPricing.map(tier => ({
        minimumQuantity: parseInt(tier.minimumQuantity) || 0,
        discountType: tier.discountType,
        discountValue: parseFloat(tier.discountValue) || 0,
        finalPrice: parseFloat(tier.finalPrice) || 0
      }));
    }

    if (status !== undefined) product.status = status;
    if (isFeatured !== undefined) product.isFeatured = String(isFeatured) === 'true';
    if (isBestSeller !== undefined) product.isBestSeller = String(isBestSeller) === 'true';
    if (isTrending !== undefined) product.isTrending = String(isTrending) === 'true';

    // Tags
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
      product.tags = tagList;
    }

    // Image Uploads
    if (req.files && req.files['featuredImage'] && req.files['featuredImage'][0]) {
      product.featuredImage = `/uploads/${req.files['featuredImage'][0].filename}`;
    } else if (req.body.featuredImage !== undefined) {
      // URL ya empty string
      product.featuredImage = req.body.featuredImage.trim();
    }

    // Gallery adjustment logic
    let existingGallery = product.gallery;
    // console.log("existingGallery:", req.body.existingGallery);
    if (req.body.existingGallery !== undefined) {
      try {
        existingGallery = typeof req.body.existingGallery === 'string'
          ? JSON.parse(req.body.existingGallery)
          : req.body.existingGallery;
      } catch (e) {
        // Fallback
      }
    }

    let uploadedGallery = [];

    if (req.files && req.files['gallery']) {
      uploadedGallery = req.files['gallery'].map(file => `/uploads/${file.filename}`);
    }

    // let galleryUrls = [];

    if (req.body.existingGallery) {
      try {
        existingGallery = JSON.parse(req.body.existingGallery);
      } catch (err) {
          existingGallery = [];
      }
    }
//     console.log("galleryUrls:", req.body.galleryUrls);
// console.log("gallery files:", req.files?.gallery);
// console.log("existingGallery:", req.body.existingGallery);

    product.gallery = [
      ...existingGallery,
      ...uploadedGallery  
    ];

    product.updatedBy = req.admin._id;
    await product.save(); // pre-validation hook will automatically recalculate sellingPrice

    // Track stock movement for product update
    if (stock !== undefined && parseInt(stock) !== previousStock) {
      await Inventory.create({
        productId: product._id,
        sku: product.SKU,
        previousStock,
        currentStock: product.stock,
        quantityChanged: product.stock - previousStock,
        movementType: 'PRODUCT_UPDATED',
        reason: 'Stock updated via product edit form.',
        updatedBy: req.admin._id
      });
    }

    // Write Audit Log
    await AuditLog.create({
      adminId: req.admin._id,
      adminEmail: req.admin.email,
      adminName: req.admin.name,
      adminRole: req.admin.role,
      action: 'PRODUCT_UPDATED',
      actionType: 'Product Updated',
      productId: product._id,
      productName: product.name,
      details: `Product '${product.name}' details updated.`,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent']
    });

    const populated = await Product.findById(product._id)
      .populate('category', 'name slug')
      .populate('subcategory', 'name slug')
      .populate('createdBy', 'name email')
      .populate('updatedBy', 'name email');

    return res.status(200).json(populated);
  } catch (error) {
    next(error);
  }
};

// Soft delete Product (SUPER_ADMIN only)
export const deleteProduct = async (req, res, next) => {
  try {
    const { id } = req.params;
    const product = await Product.findOne({ _id: id, isDeleted: false });

    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }

    product.isDeleted = true;
    product.status = 'Inactive';
    product.deletedAt = new Date();
    product.deletedBy = req.admin._id;
    product.updatedBy = req.admin._id;
    await product.save();

    // Write Audit Log
    await AuditLog.create({
      adminId: req.admin._id,
      adminEmail: req.admin.email,
      adminName: req.admin.name,
      adminRole: req.admin.role,
      action: 'PRODUCT_SOFT_DELETED',
      actionType: 'Product Soft Deleted',
      productId: product._id,
      productName: product.name,
      details: `Product '${product.name}' (SKU: ${product.SKU}) soft-deleted.`,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent']
    });

    return res.status(200).json({ message: 'Product successfully soft deleted.' });
  } catch (error) {
    next(error);
  }
};

// Restore Product (SUPER_ADMIN only)
export const restoreProduct = async (req, res, next) => {
  try {
    const { id } = req.params;
    const product = await Product.findOne({ _id: id, isDeleted: true });

    if (!product) {
      return res.status(404).json({ message: 'Deleted product not found.' });
    }

    product.isDeleted = false;
    product.deletedAt = null;
    product.deletedBy = null;
    product.updatedBy = req.admin._id;
    await product.save();

    // Write Audit Log
    await AuditLog.create({
      adminId: req.admin._id,
      adminEmail: req.admin.email,
      adminName: req.admin.name,
      adminRole: req.admin.role,
      action: 'PRODUCT_RESTORED',
      actionType: 'Product Restored',
      productId: product._id,
      productName: product.name,
      details: `Product '${product.name}' (SKU: ${product.SKU}) restored.`,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent']
    });

    return res.status(200).json({ message: 'Product successfully restored.', product });
  } catch (error) {
    next(error);
  }
};

// Permanently Delete Product (SUPER_ADMIN only)
export const permanentDeleteProduct = async (req, res, next) => {
  try {
    const { id } = req.params;
    const product = await Product.findById(id);

    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }

    await Product.findByIdAndDelete(id);

    // Write Audit Log
    await AuditLog.create({
      adminId: req.admin._id,
      adminEmail: req.admin.email,
      adminName: req.admin.name,
      adminRole: req.admin.role,
      action: 'PRODUCT_PERMANENTLY_DELETED',
      actionType: 'Product Permanently Deleted',
      productId: product._id,
      productName: product.name,
      details: `Product '${product.name}' (SKU: ${product.SKU}) permanently deleted.`,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent']
    });

    return res.status(200).json({ message: 'Product permanently deleted from database.' });
  } catch (error) {
    next(error);
  }
};
