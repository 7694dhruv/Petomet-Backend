import Order from '../models/Order.js';
import Product from '../models/Product.js';
import User from '../models/User.js';
import Category from '../models/Category.js';
import Subcategory from '../models/Subcategory.js';
import BulkOrder from '../models/BulkOrder.js';
import Wishlist from '../models/Wishlist.js';
import Cart from '../models/Cart.js';
import UserActivity from '../models/UserActivity.js';
import Notification from '../models/Notification.js';

// Helper to calculate date ranges for current and previous period comparison
const getDateFilter = (range, startDate, endDate) => {
  const currentEnd = new Date();
  let currentStart = new Date();
  
  const prevEnd = new Date();
  let prevStart = new Date();

  switch (range) {
    case 'today':
      currentStart.setHours(0, 0, 0, 0);
      currentEnd.setHours(23, 59, 59, 999);
      
      prevStart.setDate(prevStart.getDate() - 1);
      prevStart.setHours(0, 0, 0, 0);
      prevEnd.setDate(prevEnd.getDate() - 1);
      prevEnd.setHours(23, 59, 59, 999);
      break;

    case 'yesterday':
      currentStart.setDate(currentStart.getDate() - 1);
      currentStart.setHours(0, 0, 0, 0);
      currentEnd.setDate(currentEnd.getDate() - 1);
      currentEnd.setHours(23, 59, 59, 999);

      prevStart.setDate(prevStart.getDate() - 2);
      prevStart.setHours(0, 0, 0, 0);
      prevEnd.setDate(prevEnd.getDate() - 2);
      prevEnd.setHours(23, 59, 59, 999);
      break;

    case '7days':
      currentStart.setDate(currentStart.getDate() - 6);
      currentStart.setHours(0, 0, 0, 0);
      currentEnd.setHours(23, 59, 59, 999);

      prevStart.setDate(prevStart.getDate() - 13);
      prevStart.setHours(0, 0, 0, 0);
      prevEnd.setDate(prevEnd.getDate() - 7);
      prevEnd.setHours(23, 59, 59, 999);
      break;

    case '30days':
      currentStart.setDate(currentStart.getDate() - 29);
      currentStart.setHours(0, 0, 0, 0);
      currentEnd.setHours(23, 59, 59, 999);

      prevStart.setDate(prevStart.getDate() - 59);
      prevStart.setHours(0, 0, 0, 0);
      prevEnd.setDate(prevEnd.getDate() - 30);
      prevEnd.setHours(23, 59, 59, 999);
      break;

    case '90days':
      currentStart.setDate(currentStart.getDate() - 89);
      currentStart.setHours(0, 0, 0, 0);
      currentEnd.setHours(23, 59, 59, 999);

      prevStart.setDate(prevStart.getDate() - 179);
      prevStart.setHours(0, 0, 0, 0);
      prevEnd.setDate(prevEnd.getDate() - 90);
      prevEnd.setHours(23, 59, 59, 999);
      break;

    case '180days':
      currentStart.setDate(currentStart.getDate() - 179);
      currentStart.setHours(0, 0, 0, 0);
      currentEnd.setHours(23, 59, 59, 999);

      prevStart.setDate(prevStart.getDate() - 359);
      prevStart.setHours(0, 0, 0, 0);
      prevEnd.setDate(prevEnd.getDate() - 180);
      prevEnd.setHours(23, 59, 59, 999);
      break;

    case '365days':
      currentStart.setDate(currentStart.getDate() - 364);
      currentStart.setHours(0, 0, 0, 0);
      currentEnd.setHours(23, 59, 59, 999);

      prevStart.setDate(prevStart.getDate() - 729);
      prevStart.setHours(0, 0, 0, 0);
      prevEnd.setDate(prevEnd.getDate() - 365);
      prevEnd.setHours(23, 59, 59, 999);
      break;

    case 'custom':
      if (startDate) {
        currentStart = new Date(startDate);
        currentStart.setHours(0, 0, 0, 0);
      } else {
        currentStart.setDate(currentStart.getDate() - 29);
        currentStart.setHours(0, 0, 0, 0);
      }
      if (endDate) {
        currentEnd = new Date(endDate);
        currentEnd.setHours(23, 59, 59, 999);
      } else {
        currentEnd.setHours(23, 59, 59, 999);
      }
      const diffMs = currentEnd - currentStart;
      prevStart = new Date(currentStart.getTime() - diffMs - 1);
      prevEnd = new Date(currentStart.getTime() - 1);
      break;

    default: // default to 30days
      currentStart.setDate(currentStart.getDate() - 29);
      currentStart.setHours(0, 0, 0, 0);
      currentEnd.setHours(23, 59, 59, 999);

      prevStart.setDate(prevStart.getDate() - 59);
      prevStart.setHours(0, 0, 0, 0);
      prevEnd.setDate(prevEnd.getDate() - 30);
      prevEnd.setHours(23, 59, 59, 999);
      break;
  }

  return { currentStart, currentEnd, prevStart, prevEnd };
};

// Calculate comparison data structure
const calculateComparison = (current, previous) => {
  if (!previous) {
    return {
      current,
      previous: 0,
      change: current ? 100 : 0,
      up: current > 0
    };
  }
  const change = ((current - previous) / previous) * 100;
  return {
    current,
    previous,
    change: parseFloat(change.toFixed(2)),
    up: change >= 0
  };
};

export const getDashboardSummary = async (req, res, next) => {
  try {
    const { range, startDate, endDate } = req.query;
    const { currentStart, currentEnd, prevStart, prevEnd } = getDateFilter(range, startDate, endDate);

    // Queries to calculate current vs previous metrics
    const [
      currentOrdersCount,
      prevOrdersCount,
      currentRevenueAgg,
      prevRevenueAgg,
      totalCustomersCount,
      prevCustomersCount,
      currentViewsCount,
      prevViewsCount,
      totalProductsCount,
      totalCategoriesCount,
      totalSubcategoriesCount,
      inventoryStockAgg,
      lowStockCount,
      outOfStockCount,
      pendingOrdersCount,
      completedOrdersCount,
      cancelledOrdersCount,
      currentBulkCount,
      prevBulkCount,
      pendingBulkCount,
      approvedBulkCount,
      rejectedBulkCount,
      currentVisitorsCount,
      prevVisitorsCount,
      wishlistCount,
      cartCount
    ] = await Promise.all([
      // 1. Total Orders
      Order.countDocuments({ createdAt: { $gte: currentStart, $lte: currentEnd } }),
      Order.countDocuments({ createdAt: { $gte: prevStart, $lte: prevEnd } }),

      // 2. Revenue (grandTotal sum)
      Order.aggregate([
        { $match: { orderStatus: { $ne: 'Cancelled' }, createdAt: { $gte: currentStart, $lte: currentEnd } } },
        { $group: { _id: null, total: { $sum: '$grandTotal' } } }
      ]),
      Order.aggregate([
        { $match: { orderStatus: { $ne: 'Cancelled' }, createdAt: { $gte: prevStart, $lte: prevEnd } } },
        { $group: { _id: null, total: { $sum: '$grandTotal' } } }
      ]),

      // 3. Customers
      User.countDocuments({ isDeleted: { $ne: true } }),
      User.countDocuments({ isDeleted: { $ne: true }, createdAt: { $lt: currentStart } }),

      // 4. Product Views
      UserActivity.countDocuments({ action: 'PRODUCT_VIEW', createdAt: { $gte: currentStart, $lte: currentEnd } }),
      UserActivity.countDocuments({ action: 'PRODUCT_VIEW', createdAt: { $gte: prevStart, $lte: prevEnd } }),

      // 5. Products, Categories, Subcategories
      Product.countDocuments({ isDeleted: { $ne: true } }),
      Category.countDocuments(),
      Subcategory.countDocuments(),

      // 6. Inventory Total Stock
      Product.aggregate([
        { $match: { isDeleted: { $ne: true } } },
        { $group: { _id: null, totalStock: { $sum: '$stock' } } }
      ]),
      Product.countDocuments({ isDeleted: { $ne: true }, stock: { $gt: 0, $lte: 10 } }),
      Product.countDocuments({ isDeleted: { $ne: true }, stock: 0 }),

      // 7. Order Status Counts
      Order.countDocuments({ orderStatus: 'Pending', createdAt: { $gte: currentStart, $lte: currentEnd } }),
      Order.countDocuments({ orderStatus: 'Delivered', createdAt: { $gte: currentStart, $lte: currentEnd } }),
      Order.countDocuments({ orderStatus: 'Cancelled', createdAt: { $gte: currentStart, $lte: currentEnd } }),

      // 8. Bulk Orders
      BulkOrder.countDocuments({ isDeleted: { $ne: true }, createdAt: { $gte: currentStart, $lte: currentEnd } }),
      BulkOrder.countDocuments({ isDeleted: { $ne: true }, createdAt: { $gte: prevStart, $lte: prevEnd } }),
      BulkOrder.countDocuments({ isDeleted: { $ne: true }, status: 'Pending' }),
      BulkOrder.countDocuments({ isDeleted: { $ne: true }, status: 'Approved' }),
      BulkOrder.countDocuments({ isDeleted: { $ne: true }, status: 'Rejected' }),

      // 9. Website Visitors (unique IPs in UserActivity)
      UserActivity.distinct('ipAddress', { createdAt: { $gte: currentStart, $lte: currentEnd } }),
      UserActivity.distinct('ipAddress', { createdAt: { $gte: prevStart, $lte: prevEnd } }),

      // 10. Wishlist & Cart
      Wishlist.countDocuments(),
      Cart.countDocuments()
    ]);

    const currentRevenue = currentRevenueAgg[0]?.total || 0;
    const prevRevenue = prevRevenueAgg[0]?.total || 0;
    const totalInventory = inventoryStockAgg[0]?.totalStock || 0;
    const currentVisitors = currentVisitorsCount.length;
    const prevVisitors = prevVisitorsCount.length;

    // Derived analytics
    const aovCurrent = currentOrdersCount ? currentRevenue / currentOrdersCount : 0;
    const aovPrev = prevOrdersCount ? prevRevenue / prevOrdersCount : 0;
    const convCurrent = currentVisitors ? (currentOrdersCount / currentVisitors) * 100 : 0;
    const convPrev = prevVisitors ? (prevOrdersCount / prevVisitors) * 100 : 0;

    // Build the metrics mapping object
    const metrics = {
      revenue: calculateComparison(currentRevenue, prevRevenue),
      orders: calculateComparison(currentOrdersCount, prevOrdersCount),
      customers: calculateComparison(totalCustomersCount, prevCustomersCount),
      productViews: calculateComparison(currentViewsCount, prevViewsCount),
      products: { total: totalProductsCount },
      categories: { total: totalCategoriesCount },
      subcategories: { total: totalSubcategoriesCount },
      inventory: { total: totalInventory, lowStock: lowStockCount, outOfStock: outOfStockCount },
      pendingOrders: { total: pendingOrdersCount },
      completedOrders: { total: completedOrdersCount },
      cancelledOrders: { total: cancelledOrdersCount },
      bulkOrders: calculateComparison(currentBulkCount, prevBulkCount),
      pendingBulkInquiries: { total: pendingBulkCount },
      approvedBulkOrders: { total: approvedBulkCount },
      rejectedBulkOrders: { total: rejectedBulkCount },
      websiteVisitors: calculateComparison(currentVisitors, prevVisitors),
      wishlistCount: { total: wishlistCount },
      cartCount: { total: cartCount },
      averageOrderValue: calculateComparison(aovCurrent, aovPrev),
      conversionRate: calculateComparison(convCurrent, convPrev)
    };

    // 11. Top 10 Best Selling Products
    const bestSellingProducts = await Order.aggregate([
      { $match: { orderStatus: { $ne: 'Cancelled' }, createdAt: { $gte: currentStart, $lte: currentEnd } } },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.productId',
          unitsSold: { $sum: '$items.quantity' },
          revenue: { $sum: { $multiply: ['$items.price', '$items.quantity'] } }
        }
      },
      { $sort: { unitsSold: -1 } },
      { $limit: 10 },
      {
        $lookup: {
          from: 'products',
          localField: '_id',
          foreignField: '_id',
          as: 'product'
        }
      },
      { $unwind: { path: '$product', preserveNullAndEmptyArrays: true } }
    ]);

    const previousBestSellingProducts = await Order.aggregate([
  {
    $match: {
      orderStatus: { $ne: "Cancelled" },
      createdAt: {
        $gte: prevStart,
        $lte: prevEnd
      }
    }
  },
  { $unwind: "$items" },
  {
    $group: {
      _id: "$items.productId",
      unitsSold: { $sum: "$items.quantity" },
      revenue: {
        $sum: {
          $multiply: ["$items.price", "$items.quantity"]
        }
      }
    }
  }
]);

const previousMap = new Map();

previousBestSellingProducts.forEach(item => {
    previousMap.set(item._id.toString(), item);
});

    const formattedBestSellers = bestSellingProducts.filter(item => item.product).map((item) => {
      const previous = previousMap.get(item._id.toString());
      const previousRevenue = previous?.revenue || 0;
      const currentRevenue = item.revenue || 0;

      // 1. Set Smoothing Factor K (e.g. 5000 for hardware/solar catalog)
      const SMOOTHING_FACTOR_K = 87461;

      // 2. Laplace Smoothed Growth Formula
      const smoothedGrowth = ((currentRevenue - previousRevenue) / (previousRevenue + SMOOTHING_FACTOR_K)) * 100;

      return {
        id: item._id,
        name: item.product.name,
        featuredImage: item.product.featuredImage,
        unitsSold: item.unitsSold,
        revenue: item.revenue,
        // Rounded to 1 decimal place
        growth: Number(smoothedGrowth.toFixed(1)),
        stock: item.product.stock
      };
    });


    // 12. Recent Orders
    const latestOrders = await Order.find()
      .populate('userId', 'full_name company_name email')
      .sort({ createdAt: -1 })
      .limit(10);

    const formattedLatestOrders = latestOrders.map((ord) => ({
      id: ord._id,
      orderNumber: ord.orderNumber,
      customer: ord.userId ? ord.userId.full_name : ord.shippingDetails.fullName,
      email: ord.userId ? ord.userId.email : ord.shippingDetails.email,
      product: ord.invoiceSnapshot[0]?.name || 'Multiple items',
      quantity: ord.items.reduce((sum, item) => sum + item.quantity, 0),
      status: ord.orderStatus,
      amount: ord.grandTotal,
      date: ord.createdAt
    }));

    // 13. Low Stock Alert Products
    const lowStockProductsResult = await Product.find({ isDeleted: { $ne: true }, stock: { $gt: 0, $lte: 10 } })
      .select('name SKU stock price')
      .limit(10);

    // 14. Notifications Panel Alerts
    const notifications = await Notification.find({ isRead: false })
      .sort({ createdAt: -1 })
      .limit(10);

    res.status(200).json({
      success: true,
      metrics,
      bestSellingProducts: formattedBestSellers,
      latestOrders: formattedLatestOrders,
      lowStockProducts: lowStockProductsResult,
      notifications
    });
  } catch (error) {
    next(error);
  }
};

export const getRevenueAnalytics = async (req, res, next) => {
  try {
    const { range, startDate, endDate } = req.query;
    const { currentStart, currentEnd } = getDateFilter(range, startDate, endDate);

    const revenueData = await Order.aggregate([
      { $match: { orderStatus: { $ne: 'Cancelled' }, createdAt: { $gte: currentStart, $lte: currentEnd } } },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: '$grandTotal' },
          totalGst: { $sum: '$gstTotal' },
          netRevenue: { $sum: '$subtotal' }
        }
      }
    ]);

    const discountsData = await Order.aggregate([
      { $match: { orderStatus: { $ne: 'Cancelled' }, createdAt: { $gte: currentStart, $lte: currentEnd } } },
      { $unwind: '$items' },
      {
        $lookup: {
          from: 'products',
          localField: 'items.productId',
          foreignField: '_id',
          as: 'product'
        }
      },
      { $unwind: { path: '$product', preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: null,
          totalDiscounts: {
            $sum: {
              $cond: [
                { $gt: ['$product.discountPercentage', 0] },
                {
                  $multiply: [
                    { $multiply: ['$product.price', { $divide: ['$product.discountPercentage', 100] }] },
                    '$items.quantity'
                  ]
                },
                0
              ]
            }
          }
        }
      }
    ]);

    const metrics = revenueData[0] || { totalRevenue: 0, totalGst: 0, netRevenue: 0 };
    const totalDiscounts = discountsData[0]?.totalDiscounts || 0;
    const totalProfit = metrics.netRevenue * 0.20; // 20% estimated margin

    res.status(200).json({
      success: true,
      totalRevenue: metrics.totalRevenue,
      totalGst: metrics.totalGst,
      totalProfit,
      totalDiscounts,
      netRevenue: metrics.netRevenue
    });
  } catch (error) {
    next(error);
  }
};

export const getOrdersAnalytics = async (req, res, next) => {
  try {
    const { range, startDate, endDate } = req.query;
    const { currentStart, currentEnd } = getDateFilter(range, startDate, endDate);

    const matchQuery = { createdAt: { $gte: currentStart, $lte: currentEnd } };

    const [
      total,
      pending,
      processing,
      packed,
      shipped,
      delivered,
      cancelled,
      confirmed
    ] = await Promise.all([
      Order.countDocuments(matchQuery),
      Order.countDocuments({ ...matchQuery, orderStatus: 'Pending' }),
      Order.countDocuments({ ...matchQuery, orderStatus: 'Processing' }),
      Order.countDocuments({ ...matchQuery, orderStatus: 'Packed' }),
      Order.countDocuments({ ...matchQuery, orderStatus: 'Shipped' }),
      Order.countDocuments({ ...matchQuery, orderStatus: 'Delivered' }),
      Order.countDocuments({ ...matchQuery, orderStatus: 'Cancelled' }),
      Order.countDocuments({ ...matchQuery, orderStatus: 'Confirmed' })
    ]);

    res.status(200).json({
      success: true,
      total,
      pending,
      processing,
      packed,
      shipped,
      delivered,
      cancelled,
      confirmed,
      returned: 0 // Mocked returned as it's not in the Order enum
    });
  } catch (error) {
    next(error);
  }
};

export const getCustomerAnalytics = async (req, res, next) => {
  try {
    const { range, startDate, endDate } = req.query;
    const { currentStart, currentEnd } = getDateFilter(range, startDate, endDate);

    const [
      total,
      newCustomers,
      returningCustomers,
      activeCustomers
    ] = await Promise.all([
      User.countDocuments({ isDeleted: { $ne: true } }),
      User.countDocuments({ isDeleted: { $ne: true }, createdAt: { $gte: currentStart, $lte: currentEnd } }),
      // returning customer = ordered more than once
      Order.aggregate([
        { $group: { _id: '$userId', count: { $sum: 1 } } },
        { $match: { count: { $gt: 1 } } },
        { $count: 'returningCount' }
      ]),
      // active customers = has logged in or search action in this range
      UserActivity.distinct('userId', {
        userId: { $ne: null },
        createdAt: { $gte: currentStart, $lte: currentEnd }
      })
    ]);

    res.status(200).json({
      success: true,
      totalCustomers: total,
      newCustomers,
      activeCustomers: activeCustomers.length,
      returningCustomers: returningCustomers[0]?.returningCount || 0,
      guestUsers: 0, // B2B platform typically doesn't have checkout guests
      dealerAccounts: total // All accounts are B2B businesses/dealers
    });
  } catch (error) {
    next(error);
  }
};

export const getProductAnalytics = async (req, res, next) => {
  try {
    const [
      total,
      active,
      inactive,
      featured,
      lowStock,
      outOfStock
    ] = await Promise.all([
      Product.countDocuments({ isDeleted: { $ne: true } }),
      Product.countDocuments({ isDeleted: { $ne: true }, status: 'Active' }),
      Product.countDocuments({ isDeleted: { $ne: true }, status: 'Inactive' }),
      Product.countDocuments({ isDeleted: { $ne: true }, isFeatured: true }),
      Product.countDocuments({ isDeleted: { $ne: true }, stock: { $gt: 0, $lte: 10 } }),
      Product.countDocuments({ isDeleted: { $ne: true }, stock: 0 })
    ]);

    res.status(200).json({
      success: true,
      totalProducts: total,
      activeProducts: active,
      draftProducts: inactive,
      featuredProducts: featured,
      trendingProducts: featured, // Using featured as proxy
      bestSellers: 5,
      recentlyAdded: 10,
      lowStock,
      outOfStock
    });
  } catch (error) {
    next(error);
  }
};

export const getInventoryAnalytics = async (req, res, next) => {
  try {
    const [
      inventoryStockAgg,
      lowStock,
      outOfStock
    ] = await Promise.all([
      Product.aggregate([
        { $match: { isDeleted: { $ne: true } } },
        { $group: { _id: null, totalStock: { $sum: '$stock' } } }
      ]),
      Product.countDocuments({ isDeleted: { $ne: true }, stock: { $gt: 0, $lte: 10 } }),
      Product.countDocuments({ isDeleted: { $ne: true }, stock: 0 })
    ]);

    const totalStock = inventoryStockAgg[0]?.totalStock || 0;

    res.status(200).json({
      success: true,
      totalInventory: totalStock,
      availableQuantity: totalStock,
      reservedStock: 0, // Placeholder
      lowStockProducts: lowStock,
      outOfStockProducts: outOfStock
    });
  } catch (error) {
    next(error);
  }
};

export const getBulkOrderAnalytics = async (req, res, next) => {
  try {
    const [
      total,
      pending,
      approved,
      rejected
    ] = await Promise.all([
      BulkOrder.countDocuments({ isDeleted: { $ne: true } }),
      BulkOrder.countDocuments({ isDeleted: { $ne: true }, status: 'Pending' }),
      BulkOrder.countDocuments({ isDeleted: { $ne: true }, status: 'Approved' }),
      BulkOrder.countDocuments({ isDeleted: { $ne: true }, status: 'Rejected' })
    ]);

    res.status(200).json({
      success: true,
      totalBulkOrders: total,
      pendingInquiries: pending,
      approvedQuotations: approved,
      rejectedQuotations: rejected,
      convertedOrders: approved // Inquiries that successfully converted
    });
  } catch (error) {
    next(error);
  }
};

const getMongoWeek = (date) => {
  const janFirst = new Date(date.getFullYear(), 0, 1);
  const janFirstDay = janFirst.getDay();
  const firstSunday = new Date(janFirst);
  if (janFirstDay !== 0) {
    firstSunday.setDate(janFirst.getDate() + (7 - janFirstDay));
  }
  
  if (date < firstSunday) {
    return 0;
  }
  
  const msDiff = date - firstSunday;
  const daysDiff = Math.floor(msDiff / (24 * 60 * 60 * 1000));
  return Math.floor(daysDiff / 7) + 1;
};

export const getChartAnalytics = async (req, res, next) => {
  try {
    const { resolution = 'monthly', compare = 'revenue' } = req.query;
    
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const chartsData = [];
    const now = new Date();

    if (resolution === 'daily') {
      const startDate = new Date();
      startDate.setDate(now.getDate() - 29); // Last 30 days
      startDate.setHours(0, 0, 0, 0);

      // Group orders by day
      const ordersByDay = await Order.aggregate([
        { $match: { orderStatus: { $ne: 'Cancelled' }, createdAt: { $gte: startDate } } },
        {
          $group: {
            _id: { day: { $dayOfMonth: '$createdAt' }, month: { $month: '$createdAt' }, year: { $year: '$createdAt' } },
            revenue: { $sum: '$grandTotal' },
            orders: { $sum: 1 },
            profit: { $sum: { $multiply: ['$subtotal', 0.20] } }
          }
        }
      ]);

      // Group customers by day
      const customersByDay = await User.aggregate([
        { $match: { isDeleted: { $ne: true }, createdAt: { $gte: startDate } } },
        {
          $group: {
            _id: { day: { $dayOfMonth: '$createdAt' }, month: { $month: '$createdAt' }, year: { $year: '$createdAt' } },
            customers: { $sum: 1 }
          }
        }
      ]);

      // Populate last 30 days
      for (let i = 29; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        const day = d.getDate();
        const month = d.getMonth() + 1;
        const year = d.getFullYear();

        const orderMatch = ordersByDay.find(
          item => item._id.day === day && item._id.month === month && item._id.year === year
        );
        const custMatch = customersByDay.find(
          item => item._id.day === day && item._id.month === month && item._id.year === year
        );

        chartsData.push({
          name: `${day} ${monthNames[d.getMonth()]}`,
          revenue: orderMatch?.revenue || 0,
          orders: orderMatch?.orders || 0,
          profit: orderMatch?.profit || 0,
          customers: custMatch?.customers || 0
        });
      }
    } else if (resolution === 'weekly') {
      const startDate = new Date();
      startDate.setDate(now.getDate() - 55); // Last 8 weeks
      startDate.setHours(0, 0, 0, 0);

      // Group orders by week
      const ordersByWeek = await Order.aggregate([
        { $match: { orderStatus: { $ne: 'Cancelled' }, createdAt: { $gte: startDate } } },
        {
          $group: {
            _id: { week: { $week: '$createdAt' }, year: { $year: '$createdAt' } },
            revenue: { $sum: '$grandTotal' },
            orders: { $sum: 1 },
            profit: { $sum: { $multiply: ['$subtotal', 0.20] } }
          }
        }
      ]);

      // Group customers by week
      const customersByWeek = await User.aggregate([
        { $match: { isDeleted: { $ne: true }, createdAt: { $gte: startDate } } },
        {
          $group: {
            _id: { week: { $week: '$createdAt' }, year: { $year: '$createdAt' } },
            customers: { $sum: 1 }
          }
        }
      ]);

      // Populate last 8 weeks
      for (let i = 7; i >= 0; i--) {
        const d = new Date(now.getTime() - i * 7 * 24 * 60 * 60 * 1000);
        const weekNum = getMongoWeek(d);
        const year = d.getFullYear();

        const orderMatch = ordersByWeek.find(
          item => item._id.week === weekNum && item._id.year === year
        );
        const custMatch = customersByWeek.find(
          item => item._id.week === weekNum && item._id.year === year
        );

        const startOfWeek = new Date(d.getTime() - 6 * 24 * 60 * 60 * 1000);
        const name = `${startOfWeek.getDate()} ${monthNames[startOfWeek.getMonth()]} - ${d.getDate()} ${monthNames[d.getMonth()]}`;

        chartsData.push({
          name: name,
          revenue: orderMatch?.revenue || 0,
          orders: orderMatch?.orders || 0,
          profit: orderMatch?.profit || 0,
          customers: custMatch?.customers || 0
        });
      }
    } else if (resolution === 'yearly') {
      const startDate = new Date();
      startDate.setFullYear(now.getFullYear() - 4); // Last 5 years
      startDate.setMonth(0);
      startDate.setDate(1);
      startDate.setHours(0, 0, 0, 0);

      // Group orders by year
      const ordersByYear = await Order.aggregate([
        { $match: { orderStatus: { $ne: 'Cancelled' }, createdAt: { $gte: startDate } } },
        {
          $group: {
            _id: { year: { $year: '$createdAt' } },
            revenue: { $sum: '$grandTotal' },
            orders: { $sum: 1 },
            profit: { $sum: { $multiply: ['$subtotal', 0.20] } }
          }
        }
      ]);

      // Group customers by year
      const customersByYear = await User.aggregate([
        { $match: { isDeleted: { $ne: true }, createdAt: { $gte: startDate } } },
        {
          $group: {
            _id: { year: { $year: '$createdAt' } },
            customers: { $sum: 1 }
          }
        }
      ]);

      // Populate last 5 years
      for (let i = 4; i >= 0; i--) {
        const y = now.getFullYear() - i;

        const orderMatch = ordersByYear.find(item => item._id.year === y);
        const custMatch = customersByYear.find(item => item._id.year === y);

        chartsData.push({
          name: String(y),
          revenue: orderMatch?.revenue || 0,
          orders: orderMatch?.orders || 0,
          profit: orderMatch?.profit || 0,
          customers: custMatch?.customers || 0
        });
      }
    } else {
      // Default: monthly (last 6 months)
      const startDate = new Date();
      startDate.setMonth(now.getMonth() - 5);
      startDate.setDate(1);
      startDate.setHours(0, 0, 0, 0);

      // Group orders by month
      const ordersByMonth = await Order.aggregate([
        { $match: { orderStatus: { $ne: 'Cancelled' }, createdAt: { $gte: startDate } } },
        {
          $group: {
            _id: { month: { $month: '$createdAt' }, year: { $year: '$createdAt' } },
            revenue: { $sum: '$grandTotal' },
            orders: { $sum: 1 },
            profit: { $sum: { $multiply: ['$subtotal', 0.20] } }
          }
        }
      ]);

      // Group customers by month
      const customersByMonth = await User.aggregate([
        { $match: { isDeleted: { $ne: true }, createdAt: { $gte: startDate } } },
        {
          $group: {
            _id: { month: { $month: '$createdAt' }, year: { $year: '$createdAt' } },
            customers: { $sum: 1 }
          }
        }
      ]);

      // Populate last 6 months
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const m = d.getMonth() + 1;
        const y = d.getFullYear();

        const orderMatch = ordersByMonth.find(item => item._id.month === m && item._id.year === y);
        const custMatch = customersByMonth.find(item => item._id.month === m && item._id.year === y);

        chartsData.push({
          name: monthNames[d.getMonth()],
          revenue: orderMatch?.revenue || 0,
          orders: orderMatch?.orders || 0,
          profit: orderMatch?.profit || 0,
          customers: custMatch?.customers || 0
        });
      }
    }

    // Dynamic Category Sales
    const categorySales = await Order.aggregate([
      { $match: { orderStatus: { $ne: 'Cancelled' } } },
      { $unwind: '$items' },
      {
        $lookup: {
          from: 'products',
          localField: 'items.productId',
          foreignField: '_id',
          as: 'product'
        }
      },
      { $unwind: { path: '$product', preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: 'categories',
          localField: 'product.category',
          foreignField: '_id',
          as: 'category'
        }
      },
      { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: '$category.name',
          sales: { $sum: '$items.quantity' },
          revenue: { $sum: { $multiply: ['$items.price', '$items.quantity'] } }
        }
      }
    ]);

    const formattedCategorySales = categorySales.map((c) => ({
      name: c._id || 'Uncategorized',
      value: c.revenue
    }));

    res.status(200).json({
      success: true,
      salesPerformance: chartsData,
      categorySales: formattedCategorySales.length > 0 ? formattedCategorySales : [
        { name: 'Solar Panels', value: 4000 },
        { name: 'Inverters', value: 3000 },
        { name: 'Lithium Batteries', value: 2000 },
        { name: 'Accessories', value: 1500 },
        { name: 'EV Chargers', value: 800 }
      ]
    });
  } catch (error) {
    next(error);
  }
};
