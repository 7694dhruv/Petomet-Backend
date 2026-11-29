import Product from '../models/Product.js';
import Inventory from '../models/Inventory.js';
import AuditLog from '../models/AuditLog.js';
import Category from '../models/Category.js';
import mongoose from 'mongoose';

// Helper for Inventory Audit Logs
const logInventoryAudit = async (req, action, details, productId = null, productName = null) => {
  try {
    await AuditLog.create({
      adminId: req.admin._id,
      adminEmail: req.admin.email,
      adminName: req.admin.name,
      adminRole: req.admin.role,
      action: action,
      details: details,
      productId: productId,
      productName: productName,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress,
      userAgent: req.headers['user-agent']
    });
  } catch (error) {
    console.error('Inventory Audit Logging failed:', error.message);
  }
};

// Helper to determine Stock Status text
const getStockStatus = (stock) => {
  if (stock === 0) return 'Out Of Stock';
  if (stock >= 1 && stock <= 10) return 'Low Stock';
  return 'In Stock';
};

// Helper to validate stock range
const isValidStockValue = (val) => {
  return !isNaN(val) && val >= 0 && val <= 100000;
};

// 1. Get Inventory Items (ADMIN/SUPER_ADMIN)
// GET /api/inventory
export const getInventory = async (req, res, next) => {
  try {
    const { search, category, stockStatus, page = 1, limit = 10 } = req.query;

    const query = { isDeleted: false };

    // Search filter: Product Name or SKU
    if (search && search.trim()) {
      const searchRegex = new RegExp(search.trim(), 'i');
      query.$or = [
        { name: searchRegex },
        { SKU: searchRegex }
      ];
    }

    // Category filter
    if (category && category !== 'All' && mongoose.Types.ObjectId.isValid(category)) {
      query.category = category;
    }

    // Stock Status filter
    if (stockStatus && stockStatus !== 'All') {
      if (stockStatus === 'Out Of Stock') {
        query.stock = 0;
      } else if (stockStatus === 'Low Stock') {
        query.stock = { $gte: 1, $lte: 10 };
      } else if (stockStatus === 'In Stock') {
        query.stock = { $gt: 10 };
      }
    }

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    const total = await Product.countDocuments(query);
    const products = await Product.find(query)
      .populate('category', 'name slug')
      .populate('subcategory', 'name slug')
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limitNum);

    // Map calculated Stock Status & details
    const inventoryItems = products.map(p => {
      const item = p.toObject ? p.toObject() : p;
      return {
        _id: item._id,
        name: item.name,
        SKU: item.SKU,
        category: item.category,
        subcategory: item.subcategory,
        stock: item.stock,
        stockStatus: getStockStatus(item.stock),
        price: item.price,
        sellingPrice: item.sellingPrice,
        status: item.status,
        lastUpdated: item.updatedAt
      };
    });

    return res.status(200).json({
      items: inventoryItems,
      total,
      pages: Math.ceil(total / limitNum),
      currentPage: pageNum
    });
  } catch (error) {
    next(error);
  }
};

// 2. Get Product Inventory & Movement History (ADMIN/SUPER_ADMIN)
// GET /api/inventory/:productId
export const getProductInventoryDetails = async (req, res, next) => {
  try {
    const { productId } = req.params;
    const { page = 1, limit = 10 } = req.query;

    if (!mongoose.Types.ObjectId.isValid(productId)) {
      return res.status(400).json({ message: 'Invalid Product ID.' });
    }

    const product = await Product.findOne({ _id: productId, isDeleted: false })
      .populate('category', 'name')
      .populate('subcategory', 'name');

    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    const totalLogs = await Inventory.countDocuments({ productId });
    const logs = await Inventory.find({ productId })
      .populate('updatedBy', 'name email role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum);

    return res.status(200).json({
      product: {
        _id: product._id,
        name: product.name,
        SKU: product.SKU,
        category: product.category,
        subcategory: product.subcategory,
        stock: product.stock,
        stockStatus: getStockStatus(product.stock),
        lastUpdated: product.updatedAt
      },
      logs,
      totalLogs,
      pages: Math.ceil(totalLogs / limitNum),
      currentPage: pageNum
    });
  } catch (error) {
    next(error);
  }
};

// 3. Stock In (Add Stock - SUPER_ADMIN only)
// POST /api/inventory/stock-in
export const stockIn = async (req, res, next) => {
  try {
    const { productId, quantity, reason } = req.body;

    if (!productId || quantity === undefined) {
      return res.status(400).json({ message: 'Product ID and Quantity are required.' });
    }

    const qty = parseInt(quantity);
    if (isNaN(qty) || qty <= 0) {
      return res.status(400).json({ message: 'Quantity added must be a valid positive number.' });
    }

    const product = await Product.findOne({ _id: productId, isDeleted: false });
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }

    const previousStock = product.stock || 0;
    const currentStock = previousStock + qty;

    if (!isValidStockValue(currentStock)) {
      return res.status(400).json({ message: 'Stock quantity cannot exceed 100,000 units.' });
    }

    product.stock = currentStock;
    
    // Automatically manage product status state if it was out of stock
    if (product.status === 'Out of Stock' && currentStock > 0) {
      product.status = 'Active';
    }
    
    product.updatedBy = req.admin._id;
    await product.save();

    // Log Stock Movement history
    const movement = await Inventory.create({
      productId: product._id,
      sku: product.SKU,
      previousStock,
      currentStock,
      quantityChanged: qty,
      movementType: 'STOCK_IN',
      reason: reason || 'Restocked items added via admin dashboard.',
      updatedBy: req.admin._id
    });

    // Write audit log
    await logInventoryAudit(
      req,
      'STOCK_ADDED',
      `Stock increased by +${qty} (Previous: ${previousStock}, Current: ${currentStock}). Reason: ${reason || 'N/A'}`,
      product._id,
      product.name
    );

    return res.status(200).json({
      message: `Successfully added ${qty} units of stock.`,
      product: {
        _id: product._id,
        name: product.name,
        SKU: product.SKU,
        stock: product.stock,
        stockStatus: getStockStatus(product.stock)
      },
      movement
    });
  } catch (error) {
    next(error);
  }
};

// 4. Stock Out (Reduce Stock - SUPER_ADMIN only)
// POST /api/inventory/stock-out
export const stockOut = async (req, res, next) => {
  try {
    const { productId, quantity, reason } = req.body;

    if (!productId || quantity === undefined) {
      return res.status(400).json({ message: 'Product ID and Quantity are required.' });
    }

    const qty = parseInt(quantity);
    if (isNaN(qty) || qty <= 0) {
      return res.status(400).json({ message: 'Quantity reduced must be a valid positive number.' });
    }

    const product = await Product.findOne({ _id: productId, isDeleted: false });
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }

    const previousStock = product.stock || 0;
    const currentStock = previousStock - qty;

    if (currentStock < 0) {
      return res.status(400).json({ message: 'Insufficient stock. Transaction would result in negative quantity.' });
    }

    product.stock = currentStock;

    // Automatically manage status state if it goes to 0
    if (currentStock === 0) {
      product.status = 'Out of Stock';
    }

    product.updatedBy = req.admin._id;
    await product.save();

    // Log Stock Movement
    const movement = await Inventory.create({
      productId: product._id,
      sku: product.SKU,
      previousStock,
      currentStock,
      quantityChanged: -qty,
      movementType: 'STOCK_OUT',
      reason: reason || 'Stock reduction via admin dashboard.',
      updatedBy: req.admin._id
    });

    // Write audit log
    await logInventoryAudit(
      req,
      'STOCK_REDUCED',
      `Stock reduced by -${qty} (Previous: ${previousStock}, Current: ${currentStock}). Reason: ${reason || 'N/A'}`,
      product._id,
      product.name
    );

    return res.status(200).json({
      message: `Successfully reduced ${qty} units of stock.`,
      product: {
        _id: product._id,
        name: product.name,
        SKU: product.SKU,
        stock: product.stock,
        stockStatus: getStockStatus(product.stock)
      },
      movement
    });
  } catch (error) {
    next(error);
  }
};

// 5. Adjust Stock (Update Stock - ADMIN/SUPER_ADMIN)
// POST /api/inventory/adjust-stock
export const adjustStock = async (req, res, next) => {
  try {
    const { productId, newStock, reason } = req.body;

    if (!productId || newStock === undefined) {
      return res.status(400).json({ message: 'Product ID and New Stock value are required.' });
    }

    const stockVal = parseInt(newStock);
    if (!isValidStockValue(stockVal)) {
      return res.status(400).json({ message: 'New stock value must be an integer between 0 and 100,000.' });
    }

    const product = await Product.findOne({ _id: productId, isDeleted: false });
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }

    const previousStock = product.stock || 0;
    const quantityChanged = stockVal - previousStock;

    if (quantityChanged === 0) {
      return res.status(200).json({
        message: 'No adjustment needed. New stock value matches current stock.',
        product: {
          _id: product._id,
          name: product.name,
          SKU: product.SKU,
          stock: product.stock,
          stockStatus: getStockStatus(product.stock)
        }
      });
    }

    product.stock = stockVal;

    // Automatically manage status state based on stock levels
    if (stockVal === 0) {
      product.status = 'Out of Stock';
    } else if (product.status === 'Out of Stock' && stockVal > 0) {
      product.status = 'Active';
    }

    product.updatedBy = req.admin._id;
    await product.save();

    // Log Stock Movement
    const movement = await Inventory.create({
      productId: product._id,
      sku: product.SKU,
      previousStock,
      currentStock: stockVal,
      quantityChanged,
      movementType: 'MANUAL_ADJUSTMENT',
      reason: reason || 'Manual stock adjustment override.',
      updatedBy: req.admin._id
    });

    // Write audit log
    await logInventoryAudit(
      req,
      'STOCK_ADJUSTED',
      `Manual adjustment: ${previousStock} -> ${stockVal} (Change: ${quantityChanged > 0 ? '+' : ''}${quantityChanged}). Reason: ${reason || 'N/A'}`,
      product._id,
      product.name
    );

    return res.status(200).json({
      message: `Successfully adjusted stock level to ${stockVal}.`,
      product: {
        _id: product._id,
        name: product.name,
        SKU: product.SKU,
        stock: product.stock,
        stockStatus: getStockStatus(product.stock)
      },
      movement
    });
  } catch (error) {
    next(error);
  }
};

// 6. Get Inventory History logs (ADMIN/SUPER_ADMIN)
// GET /api/inventory/history
export const getInventoryHistory = async (req, res, next) => {
  try {
    const { search, category, movementType, stockStatus, startDate, endDate, page = 1, limit = 10 } = req.query;

    const query = {};

    // Date range filter
    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate) query.createdAt.$lte = new Date(endDate);
    }

    // Movement type filter
    if (movementType && movementType !== 'All') {
      query.movementType = movementType;
    }

    // Product search (resolves to matching productIds)
    // Or Category filter
    let productQuery = { isDeleted: false };
    let hasProductQuery = false;

    if (search && search.trim()) {
      const searchRegex = new RegExp(search.trim(), 'i');
      productQuery.$or = [
        { name: searchRegex },
        { SKU: searchRegex }
      ];
      hasProductQuery = true;
    }

    if (category && category !== 'All' && mongoose.Types.ObjectId.isValid(category)) {
      productQuery.category = category;
      hasProductQuery = true;
    }

    if (stockStatus && stockStatus !== 'All') {
      if (stockStatus === 'Out Of Stock') {
        productQuery.stock = 0;
      } else if (stockStatus === 'Low Stock') {
        productQuery.stock = { $gte: 1, $lte: 10 };
      } else if (stockStatus === 'In Stock') {
        productQuery.stock = { $gt: 10 };
      }
      hasProductQuery = true;
    }

    if (hasProductQuery) {
      const matchedProducts = await Product.find(productQuery).select('_id');
      const productIds = matchedProducts.map(p => p._id);
      query.productId = { $in: productIds };
    }

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    const total = await Inventory.countDocuments(query);
    const logs = await Inventory.find(query)
      .populate({
        path: 'productId',
        select: 'name SKU price sellingPrice category',
        populate: {
          path: 'category',
          select: 'name'
        }
      })
      .populate('updatedBy', 'name email role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum);

    return res.status(200).json({
      logs,
      total,
      pages: Math.ceil(total / limitNum),
      currentPage: pageNum
    });
  } catch (error) {
    next(error);
  }
};

// 7. Export Inventory Reports (SUPER_ADMIN only)
// GET /api/inventory/reports/export
export const exportInventoryReports = async (req, res, next) => {
  try {
    if (req.admin.role !== 'SUPER_ADMIN') {
      return res.status(403).json({ message: 'Access denied: Only Super Administrators can export reports.' });
    }

    const { reportType, movementType, startDate, endDate } = req.query;

    if (!reportType) {
      return res.status(400).json({ message: 'Report type is required.' });
    }

    let csvContent = '';
    let filename = '';

    if (reportType === 'low_stock') {
      filename = 'low_stock_report.csv';
      const products = await Product.find({ isDeleted: false, stock: { $gte: 1, $lte: 10 } })
        .populate('category', 'name')
        .populate('subcategory', 'name');

      csvContent = 'Product Name,SKU,Category,Subcategory,MRP,Selling Price,Current Stock,Stock Status\n';
      products.forEach(p => {
        csvContent += `"${p.name.replace(/"/g, '""')}",${p.SKU},"${p.category?.name || ''}","${p.subcategory?.name || ''}",${p.price},${p.sellingPrice},${p.stock},Low Stock\n`;
      });

    } else if (reportType === 'out_of_stock') {
      filename = 'out_of_stock_report.csv';
      const products = await Product.find({ isDeleted: false, stock: 0 })
        .populate('category', 'name')
        .populate('subcategory', 'name');

      csvContent = 'Product Name,SKU,Category,Subcategory,MRP,Selling Price,Current Stock,Stock Status\n';
      products.forEach(p => {
        csvContent += `"${p.name.replace(/"/g, '""')}",${p.SKU},"${p.category?.name || ''}","${p.subcategory?.name || ''}",${p.price},${p.sellingPrice},${p.stock},Out Of Stock\n`;
      });

    } else if (reportType === 'summary') {
      filename = 'product_stock_summary.csv';
      const products = await Product.find({ isDeleted: false })
        .populate('category', 'name')
        .populate('subcategory', 'name');

      csvContent = 'Product Name,SKU,Category,Subcategory,MRP,Selling Price,Current Stock,Stock Status,Product Status\n';
      products.forEach(p => {
        const status = getStockStatus(p.stock);
        csvContent += `"${p.name.replace(/"/g, '""')}",${p.SKU},"${p.category?.name || ''}","${p.subcategory?.name || ''}",${p.price},${p.sellingPrice},${p.stock},${status},${p.status}\n`;
      });

    } else if (reportType === 'movement') {
      filename = 'inventory_movement_report.csv';
      const query = {};

      if (movementType && movementType !== 'All') {
        query.movementType = movementType;
      }
      if (startDate || endDate) {
        query.createdAt = {};
        if (startDate) query.createdAt.$gte = new Date(startDate);
        if (endDate) query.createdAt.$lte = new Date(endDate);
      }

      const logs = await Inventory.find(query)
        .populate('productId', 'name SKU')
        .populate('updatedBy', 'name email role')
        .sort({ createdAt: -1 });

      csvContent = 'Date & Time,SKU,Product Name,Movement Type,Qty Changed,Previous Stock,New Stock,Operator,Operator Email,Reason\n';
      logs.forEach(l => {
        const pName = l.productId ? l.productId.name : 'Unknown Product';
        const pSKU = l.productId ? l.productId.SKU : l.sku;
        const operatorName = l.updatedBy ? l.updatedBy.name : 'System';
        const operatorEmail = l.updatedBy ? l.updatedBy.email : '';
        const timestamp = new Date(l.createdAt).toISOString();

        csvContent += `${timestamp},${pSKU},"${pName.replace(/"/g, '""')}",${l.movementType},${l.quantityChanged},${l.previousStock},${l.currentStock},"${operatorName.replace(/"/g, '""')}",${operatorEmail},"${(l.reason || '').replace(/"/g, '""')}"\n`;
      });

    } else {
      return res.status(400).json({ message: 'Invalid Report type.' });
    }

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.status(200).send(csvContent);
  } catch (error) {
    next(error);
  }
};

// 8. Integration: Simulate Order Placement & Cancellation
// POST /api/inventory/simulate-order
export const simulateOrder = async (req, res, next) => {
  try {
    const { productId, quantity, orderId, action } = req.body;

    if (!productId || !quantity || !orderId || !action) {
      return res.status(400).json({ message: 'Product ID, Quantity, Order ID, and Action are required.' });
    }

    const qty = parseInt(quantity);
    if (isNaN(qty) || qty <= 0) {
      return res.status(400).json({ message: 'Order quantity must be a positive integer.' });
    }

    const product = await Product.findOne({ _id: productId, isDeleted: false });
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }

    const previousStock = product.stock || 0;
    let currentStock = previousStock;
    let movementType = '';
    let qtyChanged = 0;

    if (action === 'placed') {
      currentStock = previousStock - qty;
      if (currentStock < 0) {
        return res.status(400).json({ message: 'Insufficient stock to fulfill this order.' });
      }
      movementType = 'ORDER_PLACED';
      qtyChanged = -qty;
    } else if (action === 'cancelled') {
      currentStock = previousStock + qty;
      if (!isValidStockValue(currentStock)) {
        return res.status(400).json({ message: 'Adjusted stock quantity exceeds limits.' });
      }
      movementType = 'ORDER_CANCELLED';
      qtyChanged = qty;
    } else {
      return res.status(400).json({ message: 'Invalid action. Must be "placed" or "cancelled".' });
    }

    product.stock = currentStock;

    // Adjust status
    if (currentStock === 0) {
      product.status = 'Out of Stock';
    } else if (product.status === 'Out of Stock' && currentStock > 0) {
      product.status = 'Active';
    }

    await product.save();

    // Log Stock Movement
    const movement = await Inventory.create({
      productId: product._id,
      sku: product.SKU,
      previousStock,
      currentStock,
      quantityChanged: qtyChanged,
      movementType,
      reason: `Automated integration trigger: Order ID ${orderId}`,
      updatedBy: req.admin ? req.admin._id : null
    });

    // Write audit log if done in an admin context
    if (req.admin) {
      await logInventoryAudit(
        req,
        action === 'placed' ? 'ORDER_STOCK_REDUCED' : 'ORDER_STOCK_RESTORED',
        `Automated order stock adjustment: Order ID ${orderId}, Qty: ${qty} (Change: ${qtyChanged}).`,
        product._id,
        product.name
      );
    }

    return res.status(200).json({
      message: `Order simulated successfully. Stock level updated to ${currentStock}.`,
      productId: product._id,
      sku: product.SKU,
      previousStock,
      currentStock,
      quantityChanged: qtyChanged,
      movement
    });
  } catch (error) {
    next(error);
  }
};
