import mongoose from 'mongoose';
import fs from 'fs';
import csv from 'csv-parser';
import Product from '../models/Product.js';
import Category from '../models/Category.js';
import Subcategory from '../models/Subcategory.js';
import Brand from '../models/Brand.js';
import Inventory from '../models/Inventory.js';
import AuditLog from '../models/AuditLog.js';

// Helper to generate unique slug for products
const generateProductSlug = async (name, existingSlugsSet) => {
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
    if (!existingSlugsSet.has(uniqueSlug)) {
      // Also double check database just in case
      const existing = await Product.findOne({ slug: uniqueSlug, isDeleted: { $ne: true } });
      if (!existing) {
        break;
      }
    }
    uniqueSlug = `${slug}-${counter}`;
    counter++;
  }
  return uniqueSlug;
};

// Helper to escape cells for CSV output (prevents CSV Injection)
const escapeCSV = (val) => {
  if (val === null || val === undefined) return '';
  let str = String(val);
  if (str.startsWith('=') || str.startsWith('+') || str.startsWith('-') || str.startsWith('@')) {
    str = `'` + str;
  }
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    str = `"` + str.replace(/"/g, '""') + `"`;
  }
  return str;
};

// Helper to check if a schema path is an array
const isArrayPath = (schema, pathKey) => {
  const path = schema.paths[pathKey];
  if (!path) return false;
  return path.instance === 'Array' || path.constructor.name === 'DocumentArray' || path.constructor.name === 'SchemaArray';
};

// Discover writable/importable fields dynamically from Product schema
const getImportableFields = (schema) => {
  const fields = [];
  const excludedFields = [
    '_id', '__v', 'createdAt', 'updatedAt', 'createdBy', 'updatedBy',
    'isDeleted', 'deletedAt', 'deletedBy', 'sellingPrice', 'rating', 'numberOfReviews'
  ];

  for (const pathKey of Object.keys(schema.paths)) {
    if (excludedFields.includes(pathKey)) continue;

    // Check if the path is a sub-path of an array
    const pathParts = pathKey.split('.');
    let isSubOfArray = false;
    for (let i = 1; i < pathParts.length; i++) {
      const parentPath = pathParts.slice(0, i).join('.');
      if (isArrayPath(schema, parentPath)) {
        isSubOfArray = true;
        break;
      }
    }
    if (isSubOfArray) continue;

    // If it's a nested object parent (e.g. seo if seo.title exists), skip the parent, keep leaf keys
    const hasSubPaths = Object.keys(schema.paths).some(k => k.startsWith(pathKey + '.'));
    if (hasSubPaths && !isArrayPath(schema, pathKey)) {
      continue;
    }

    fields.push(pathKey);
  }
  return fields;
};

// Get descriptive example values for fields
const getExampleValue = (field, schema) => {
  if (field === 'name') return '';
  if (field === 'slug') return '';
  if (field === 'SKU') return '';
  if (field === 'category') return '';
  if (field === 'subcategory') return '';
  if (field === 'brand') return '';
  if (field === 'shortDescription') return '';
  if (field === 'fullDescription') return '';
  if (field === 'price') return ;
  if (field === 'discountPercentage') return ;
  if (field === 'gstPercentage') return;
  if (field === 'stock') return ;
  if (field === 'status') return 'Active';
  if (field === 'isFeatured') return '';
  if(field === 'isBestSeller') return '';
  if(field === 'isTrending') return '';
  if (field === 'gallery') return '/uploads/panel1.jpg|/uploads/panel2.jpg';
  if (field === 'tags') return '';
  if (field === 'seoTitle') return '';
  if (field === 'seoDescription') return '';
  if (field === 'quantityPricing') return '3:5%|7:10%|15:20%';
  if (field === 'isQuantityPricingEnabled') return '';
  if (field === 'isBulkOrderAvailable') return 'false';
  if (field === 'minimumBulkQuantity') return '0';
  if (field === 'bulkPrice') return '';
  if (field === 'contactSalesRequired') return 'false';
  if (field === 'allowQuoteRequest') return 'true';
  if (field === 'bulkOrderNote') return '';

  const path = schema.paths[field];
  if (!path) return '';
  if (path.instance === 'Number') return 0;
  if (path.instance === 'Boolean') return 'false';
  if (path.instance === 'Date') return '2026-07-03';
  return '';
};

/**
 * GET /api/products/import/template
 * Generates a dynamic CSV template and serves it as a file.
 */
export const downloadTemplate = async (req, res, next) => {
  try {
    const fields = getImportableFields(Product.schema);
    const headers = fields.map(f => escapeCSV(f)).join(',');
    const exampleValues = fields.map(f => escapeCSV(getExampleValue(f, Product.schema))).join(',');

    const csvContent = `${headers}\r\n${exampleValues}\r\n`;

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename=products-import-template.csv');
    
    // Serve with UTF-8 BOM
    return res.status(200).send('\uFEFF' + csvContent);
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/products/import
 * Supports two phases:
 * 1. Validate only (dryRun: validateOnly=true) -> Returns row validation results.
 * 2. Import (validateOnly=false) -> Resolves, validates, and bulk inserts valid rows.
 */
export const importProducts = async (req, res, next) => {
  if (!req.file) {
    return res.status(400).json({ message: 'CSV file upload is required.' });
  }

  const validateOnly = req.query.validateOnly === 'true';
  const filePath = req.file.path;

  try {
    // 1. Preload relational collections for quick maps
    const categories = await Category.find({ isDeleted: { $ne: true } }).lean();
    const subcategories = await Subcategory.find({ isDeleted: { $ne: true } }).lean();
    const brands = await Brand.find({ isDeleted: { $ne: true } }).lean();

    const categoryMap = new Map(categories.map(c => [c.name.trim().toLowerCase(), c]));
    const brandMap = new Map(brands.map(b => [b.name.trim().toLowerCase(), b]));

    const subcategoryMap = new Map();
    for (const sub of subcategories) {
      const key = `${sub.category.toString()}:${sub.name.trim().toLowerCase()}`;
      subcategoryMap.set(key, sub);
    }

    // 2. Fetch existing names, SKUs, and slugs to prevent duplicate conflicts
    const existingProducts = await Product.find({ isDeleted: { $ne: true } }, { SKU: 1, slug: 1, name: 1 }).lean();
    const existingSKUs = new Set(existingProducts.map(p => p.SKU.trim().toUpperCase()));
    const existingSlugs = new Set(existingProducts.map(p => p.slug.trim().toLowerCase()));
    const existingNames = new Set(existingProducts.map(p => p.name.trim().toLowerCase()));

    const rows = [];
    
    // Read the file and parse it using streams
    await new Promise((resolve, reject) => {
      fs.createReadStream(filePath)
        .pipe(csv())
        .on('data', (row) => {
          rows.push(row);
        })
        .on('end', resolve)
        .on('error', reject);
    });

    const validationResults = [];
    const validRowsToInsert = [];
    let rowNumber = 1; // 1-based index (Header is row 1, but we treat first data row as Row 2)

    for (const rawRow of rows) {
      rowNumber++;
      const rowErrors = [];
      const data = {};

      // Cleanup rawRow keys (trim whitespace from columns and headers)
      const row = {};
      for (const [k, v] of Object.entries(rawRow)) {
        row[k.trim()] = v ? v.trim() : '';
      }

      // Name Validation
      const name = row.name;
      if (!name) {
        rowErrors.push('Product Name is required.');
      } else {
        data.name = name;
        if (existingNames.has(name.toLowerCase())) {
          // Warning/Optional Error
          rowErrors.push('Duplicate product name exists in system.');
        } else {
          existingNames.add(name.toLowerCase());
        }
      }

      // SKU Validation
      let sku = row.SKU;
      if (sku) {
        sku = sku.toUpperCase();
        if (existingSKUs.has(sku)) {
          rowErrors.push(`Duplicate SKU "${sku}" detected.`);
        } else {
          existingSKUs.add(sku);
          data.SKU = sku;
        }
      } else {
        // Will auto generate
        data.SKU = '';
      }

      // Slug Validation
      let slug = row.slug;
      if (slug) {
        slug = slug.toLowerCase();
        const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
        if (!slugRegex.test(slug)) {
          rowErrors.push('Invalid Slug format (lowercase letters, numbers, and hyphens only).');
        } else if (existingSlugs.has(slug)) {
          rowErrors.push(`Duplicate slug "${slug}" detected.`);
        } else {
          existingSlugs.add(slug);
          data.slug = slug;
        }
      } else {
        // Will auto generate
        data.slug = '';
      }

      // Category Validation
      const categoryName = row.category;
      let categoryId = null;
      if (!categoryName) {
        rowErrors.push('Category is required.');
      } else {
        const cat = categoryMap.get(categoryName.toLowerCase());
        if (!cat) {
          rowErrors.push(`Category "${categoryName}" does not exist.`);
        } else {
          categoryId = cat._id;
          data.category = cat._id;
        }
      }

      // Subcategory Validation
      // const subcategoryName = row.subcategory;
      // if (!subcategoryName) {
      //   rowErrors.push('Subcategory is required.');
      // } else if (categoryId) {
      //   const sub = subcategoryMap.get(`${categoryId.toString()}:${subcategoryName.toLowerCase()}`);
      //   if (!sub) {
      //     rowErrors.push(`Subcategory "${subcategoryName}" does not exist under Category "${categoryName}".`);
      //   } else {
      //     data.subcategory = sub._id;
      //   }
      // }

      // Brand Validation
      const brandName = row.brand;
      if (brandName) {
        const br = brandMap.get(brandName.toLowerCase());
        if (!br) {
          rowErrors.push(`Brand "${brandName}" does not exist.`);
        } else {
          data.brand = br._id;
        }
      }

      // Price Validation
      const price = parseFloat(row.price);
      if (isNaN(price) || price <= 0) {
        rowErrors.push('Price (MRP) is required and must be greater than 0.');
      } else {
        data.price = price;
      }

      // Discount Percentage Validation
      const discount = row.discountPercentage ? parseFloat(row.discountPercentage) : 0;
      if (isNaN(discount) || discount < 0 || discount > 100) {
        rowErrors.push('Discount percentage must be between 0 and 100.');
      } else {
        data.discountPercentage = discount;
      }

      // GST Percentage Validation
      const gst = parseInt(row.gstPercentage);
      if (isNaN(gst) || ![5, 12, 18].includes(gst)) {
        rowErrors.push('GST percentage must be 5, 12, or 18.');
      } else {
        data.gstPercentage = gst;
      }

      // Stock Validation
      const stock = row.stock ? parseInt(row.stock) : 0;
      if (isNaN(stock) || stock < 0 || stock > 100000) {
        rowErrors.push('Stock quantity must be between 0 and 100,000.');
      } else {
        data.stock = stock;
      }

      // Simple Text Badges
      data.shortDescription = row.shortDescription || '';
      data.fullDescription = row.fullDescription || '';
      data.featuredImage = row.featuredImage || '';
      data.shippingWeight = row.shippingWeight || '';
      data.itemDimensions = row.itemDimensions || '';
      data.materialsUsed = row.materialsUsed || '';
      data.warranty = row.warranty || '';
      data.delivery = row.delivery || '';
      data.returns = row.returns || '';
      data.checkout = row.checkout || '';
      data.status = row.status || 'Active';
      if (!['Active', 'Inactive', 'Out of Stock'].includes(data.status)) {
        rowErrors.push('Status must be one of: Active, Inactive, Out of Stock.');
      }

      // Booleans
      data.isFeatured = row.isFeatured === 'true' || row.isFeatured === '1';
      data.isBestSeller = row.isBestSeller === 'true' || row.isBestSeller === '1';
      data.isTrending = row.isTrending === 'true' || row.isTrending === '1';
      data.isBulkOrderAvailable = row.isBulkOrderAvailable === 'true' || row.isBulkOrderAvailable === '1';
      data.contactSalesRequired = row.contactSalesRequired === 'true' || row.contactSalesRequired === '1';
      data.allowQuoteRequest = row.allowQuoteRequest !== 'false' && row.allowQuoteRequest !== '0';
      data.isQuantityPricingEnabled = row.isQuantityPricingEnabled === 'true' || row.isQuantityPricingEnabled === '1';

      data.minimumBulkQuantity = parseInt(row.minimumBulkQuantity) || 0;
      data.bulkPrice = row.bulkPrice ? parseFloat(row.bulkPrice) : undefined;
      data.bulkOrderNote = row.bulkOrderNote || '';

      // SEO
      data.seoTitle = row.seoTitle || '';
      data.seoDescription = row.seoDescription || '';

      // Arrays parsed via separators
      data.gallery = row.gallery ? row.gallery.split('|').map(url => url.trim()).filter(Boolean) : [];
      data.tags = row.tags ? row.tags.split('|').map(tag => tag.trim()).filter(Boolean) : [];

      // Quantity Pricing parsing
      // Pattern: minimumQuantity:discountValue%|... or minimumQuantity:discountValue
      let quantityPricing = [];
      if (data.isQuantityPricingEnabled && row.quantityPricing) {
        const tiers = row.quantityPricing.split('|');
        for (const tier of tiers) {
          const parts = tier.split(':');
          if (parts.length >= 2) {
            const minQty = parseInt(parts[0]);
            const valStr = parts[1].trim();
            const isPercent = valStr.endsWith('%');
            const discValue = parseFloat(isPercent ? valStr.slice(0, -1) : valStr);

            if (isNaN(minQty) || minQty < 1) {
              rowErrors.push(`Invalid Qty in Pricing Tier "${tier}". Must be >= 1.`);
            } else if (isNaN(discValue) || discValue < 0) {
              rowErrors.push(`Invalid Discount Value in Pricing Tier "${tier}". Must be positive.`);
            } else if (isPercent && discValue > 100) {
              rowErrors.push(`Percentage discount cannot exceed 100% in Tier "${tier}".`);
            } else {
              quantityPricing.push({
                minimumQuantity: minQty,
                discountType: isPercent ? 'percentage' : 'fixed',
                discountValue: discValue,
                finalPrice: 0 // Will be calculated by Product Schema hook pre('validate')
              });
            }
          } else if (tier.trim()) {
            rowErrors.push(`Invalid quantity pricing tier format: "${tier}". Use Qty:Discount.`);
          }
        }
      }
      data.quantityPricing = quantityPricing;

      // Validation Results tracking
      const isValid = rowErrors.length === 0;
      validationResults.push({
        rowNumber,
        name: name || 'N/A',
        SKU: row.SKU || 'N/A',
        category: categoryName || 'N/A',
        price: row.price || 'N/A',
        status: row.status || 'Active',
        isValid,
        errors: rowErrors.join('; ')
      });

      if (isValid) {
        validRowsToInsert.push(data);
      }
    }

    // Clean up uploaded file
    try {
      fs.unlinkSync(filePath);
    } catch (err) {
      console.error('Failed to delete temp file:', err);
    }

    // Response for Dry Run / Validate Only
    if (validateOnly) {
      return res.status(200).json({
        success: true,
        totalRows: rows.length,
        validCount: validRowsToInsert.length,
        invalidCount: rows.length - validRowsToInsert.length,
        rows: validationResults
      });
    }

    // 3. INSERT VALID PRODUCTS INTO DATABASE
    let importedCount = 0;
    const insertedProducts = [];
    const errors = [];

    // Session Transaction support
    let session = null;
    try {
      const isMasterResult = await mongoose.connection.db.admin().command({ isMaster: 1 });
      if (isMasterResult.setName) {
        session = await mongoose.startSession();
        session.startTransaction();
      }
    } catch (e) {
      session = null; // Fallback to no session/transaction
    }

    try {
      const batchSize = 500;
      for (let i = 0; i < validRowsToInsert.length; i += batchSize) {
        const batch = validRowsToInsert.slice(i, i + batchSize);
        
        // Prepare fully populated fields
        for (const data of batch) {
          // Generate SKU if empty
          if (!data.SKU) {
            let uniqueSKU = '';
            while (true) {
              const rand = Math.floor(100 + Math.random() * 900);
              const testSKU = `SOL-${Date.now().toString(36).toUpperCase()}-${rand}`;
              if (!existingSKUs.has(testSKU)) {
                uniqueSKU = testSKU;
                existingSKUs.add(uniqueSKU);
                break;
              }
            }
            data.SKU = uniqueSKU;
          }

          // Generate Slug if empty
          if (!data.slug) {
            data.slug = await generateProductSlug(data.name, existingSlugs);
            existingSlugs.add(data.slug);
          }

          // Create SEO fields if empty
          if (!data.seoTitle) {
            data.seoTitle = data.name;
          }
          if (!data.seoDescription) {
            data.seoDescription = data.shortDescription || data.name;
          }

          // Set creators
          data.createdBy = req.admin._id;
          data.updatedBy = req.admin._id;
        }

        // Insert batch
        const insertOptions = session ? { session, ordered: false } : { ordered: false };
        const docs = await Product.insertMany(batch, insertOptions);
        insertedProducts.push(...docs);
        importedCount += docs.length;

        // Create Inventory Records for stock movements
        const inventoryOptions = session ? { session } : undefined;
        for (const doc of docs) {
          await Inventory.create([{
            productId: doc._id,
            sku: doc.SKU,
            previousStock: 0,
            currentStock: doc.stock,
            quantityChanged: doc.stock,
            movementType: 'PRODUCT_CREATED',
            reason: 'Initial stock set during CSV bulk import.',
            updatedBy: req.admin._id
          }], inventoryOptions);
        }
      }

      if (session) {
        await session.commitTransaction();
        session.endSession();
      }
    } catch (err) {
      if (session) {
        await session.abortTransaction();
        session.endSession();
      }
      throw err;
    }

    // Write audit log entry summarizing import
    if (importedCount > 0) {
      await AuditLog.create({
        adminId: req.admin._id,
        adminEmail: req.admin.email,
        adminName: req.admin.name,
        adminRole: req.admin.role,
        action: 'PRODUCT_CSV_IMPORT',
        actionType: 'Product Import',
        details: `Successfully imported ${importedCount} products via CSV bulk upload (Skipped: ${rows.length - importedCount}).`,
        ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress,
        userAgent: req.headers['user-agent']
      });
    }

    // Collect errors list for response
    const failedRows = validationResults.filter(r => !r.isValid);
    failedRows.forEach(f => {
      errors.push({
        row: `Row ${f.rowNumber}`,
        name: f.name,
        SKU: f.SKU,
        reason: f.errors
      });
    });

    return res.status(200).json({
      success: true,
      totalRows: rows.length,
      imported: importedCount,
      failed: rows.length - importedCount,
      errors
    });
  } catch (error) {
    // Delete file if failed
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch (err) {
      // Ignore
    }
    next(error);
  }
};
