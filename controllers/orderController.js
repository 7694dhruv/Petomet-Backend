import Order from "../models/Order.js";
import Product from "../models/Product.js";
import Inventory from "../models/Inventory.js";
import UserActivity from "../models/UserActivity.js";
import Counter from "../models/Counter.js";
import Cart from "../models/Cart.js";
import User from "../models/User.js";
import Address from "../models/Address.js";
import Coupon from "../models/Coupon.js";
import ShippingSettings from "../models/ShippingSettings.js";
import { parseUAString } from "./userActivityController.js";

const sendResponse = (res, statusCode, success, message, data = {}) => {
  return res.status(statusCode).json({
    success,
    message,
    ...data,
  });
};

export const createOrder = async (req, res, next) => {
  try {
    const { items, shippingDetails, paymentMethod, couponCode } = req.body;
    const userId = req.user._id;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return sendResponse(res, 400, false, "Order items are required.");
    }
    if (!shippingDetails) {
      return sendResponse(res, 400, false, "Shipping details are required.");
    }

    const {
      fullName,
      companyName,
      email,
      mobileNumber,
      country,
      state,
      city,
      pincode,
      fullAddress,
      gstNumber,
    } = shippingDetails;
    if (
      !fullName ||
      !companyName ||
      !email ||
      !mobileNumber ||
      !country ||
      !state ||
      !city ||
      !pincode ||
      !fullAddress
    ) {
      return sendResponse(
        res,
        400,
        false,
        "All required shipping details fields must be filled.",
      );
    }

    // Checkout GST Validation & Sync Logic
    const rawGst = gstNumber?.trim().toUpperCase();
    if (rawGst) {
      // 1. Format Check (15-character GSTIN regex)
      const GST_REGEX =
        /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/i;
      if (!GST_REGEX.test(rawGst)) {
        return sendResponse(
          res,
          400,
          false,
          "Invalid GST identification number format.",
        );
      }

      // 2. Check if GST is already registered to another user (Duplication check)
      const gstExists = await User.findOne({
        gst: rawGst,
        _id: { $ne: userId },
      });
      if (gstExists) {
        return sendResponse(
          res,
          400,
          false,
          "A company with this GST number already exists.",
        );
      }

      // 3. User document update (profile update)
      const dbUser = await User.findById(userId);
      if (dbUser && dbUser.gst !== rawGst) {
        dbUser.gst = rawGst;
        await dbUser.save();

        // 4. Sync new GST to all existing Address Book entries of this user
        try {
          const userAddresses = await Address.find({ userId });
          for (const addr of userAddresses) {
            try {
              const parsed = JSON.parse(addr.address);
              parsed.gstNumber = rawGst;
              addr.address = JSON.stringify(parsed);
              await addr.save();
            } catch (jsonErr) {
              console.error(
                `Failed to parse address JSON in createOrder sync:`,
                jsonErr.message,
              );
            }
          }
        } catch (syncErr) {
          console.error(
            "Failed to sync GST with address book in createOrder:",
            syncErr.message,
          );
        }
      }
    }

    // Atomic transaction for order/invoice sequence numbers
    const counter = await Counter.findOneAndUpdate(
      { id: "order" },
      { $inc: { seq: 1 } },
      { new: true, upsert: true },
    );
    const seqString = String(counter.seq).padStart(5, "0");
    const orderNumber = `SOL-ORD-2026${seqString}`;
    const invoiceNumber = `INV-2026${seqString}`;

    let subtotal = 0; // Base Amount (Without GST)
    let gstTotal = 0; // Total GST
    let grandTotal = 0; // Final Amount (With GST)
    let sellingTotal = 0; // GST Inclusive Total
    let totalBulkDiscount = 0;
    let totalOfferPrice = 0;
    const orderItems = [];
    const invoiceSnapshot = [];

    // Verify stock and compute pricing details
    for (const item of items) {
      const product = await Product.findOne({
        _id: item.productId,
        isDeleted: false,
      });
      if (!product) {
        return sendResponse(res, 404, false, `Product not found.`);
      }

      if (product.stock < item.quantity) {
        return sendResponse(
          res,
          400,
          false,
          `Insufficient stock for product "${product.name}". Available: ${product.stock}`,
        );
      }

      const isOffer =
        item.isOfferOfWeek === true || item.isOfferOfWeek === "true";
      const offerPriceVal = parseFloat(item.offerPrice) || 0;

      // Quantity-based discount calculation using Offer Price as base if applicable
      let basePrice = isOffer ? offerPriceVal : product.sellingPrice;
      let unitPrice = basePrice;
      let appliedTier = null;
      let savings = 0;

      if (
        product.isQuantityPricingEnabled &&
        product.quantityPricing &&
        product.quantityPricing.length > 0
      ) {
        // Sort tiers descending by quantity
        const sortedTiers = [...product.quantityPricing].sort(
          (a, b) => b.minimumQuantity - a.minimumQuantity,
        );
        const matchedTier = sortedTiers.find(
          (tier) => item.quantity >= tier.minimumQuantity,
        );
        if (matchedTier) {
          if (isOffer) {
            if (matchedTier.discountType === "percentage") {
              unitPrice = basePrice * (1 - matchedTier.discountValue / 100);
            } else if (matchedTier.discountType === "fixed") {
              unitPrice = Math.max(0, basePrice - matchedTier.discountValue);
            }
          } else {
            unitPrice = matchedTier.finalPrice;
          }
          appliedTier = {
            minimumQuantity: matchedTier.minimumQuantity,
            discountType: matchedTier.discountType,
            discountValue: matchedTier.discountValue,
            finalPrice: unitPrice,
          };
          savings = Math.max(0, (basePrice - unitPrice) * item.quantity);
        }
      }

      if (isOffer) {
        totalOfferPrice += basePrice * item.quantity;
      }

      const lineTotal = unitPrice * item.quantity; // GST Inclusive
      const gstPercentage = Number(product.gstPercentage || 0);

      // Base Amount (Without GST)
      const baseLineTotal = lineTotal / (1 + gstPercentage / 100);

      // GST Amount
      const lineGst = lineTotal - baseLineTotal;

      subtotal += baseLineTotal;
      gstTotal += lineGst;
      sellingTotal += lineTotal;
      totalBulkDiscount += savings;

      orderItems.push({
        productId: product._id,
        quantity: item.quantity,
        price: unitPrice,
        gst: gstPercentage,
        originalPrice: basePrice,
        savings,
        appliedTier,
        isOfferOfWeek: isOffer,
        offerPriceUsed: isOffer,
        offerPrice: isOffer ? offerPriceVal : undefined,
      });

      invoiceSnapshot.push({
        name: product.name,
        sku: product.SKU,
        quantity: item.quantity,
        price: unitPrice,
        gst: gstPercentage,
        lineTotal,
        originalPrice: basePrice,
        savings,
        appliedTier,
        isOfferOfWeek: isOffer,
        offerPriceUsed: isOffer,
        offerPrice: isOffer ? offerPriceVal : undefined,
      });

      // Deduct stock
      const prevStock = product.stock;
      product.stock -= item.quantity;
      await product.save();

      // Track stock audit trail
      await Inventory.create({
        productId: product._id,
        sku: product.SKU,
        previousStock: prevStock,
        currentStock: product.stock,
        quantityChanged: -item.quantity,
        movementType: "ORDER_PLACED",
        reason: `Deduction for order ${orderNumber}.`,
      });
    }

    subtotal = Math.round(subtotal * 100) / 100;
    gstTotal = Math.round(gstTotal * 100) / 100;
    sellingTotal = Math.round(sellingTotal * 100) / 100;

    // Fetch active shipping configuration
    const shippingConfig = await ShippingSettings.findOne();
    let shippingChargeVal = 0;
    let shippingGSTVal = 0;
    let totalShippingVal = 0;
    let shippingTypeVal = "fixed";
    let estimatedDeliveryVal = "";
    let shippingLabelVal = "Shipping";

    if (
      shippingConfig &&
      shippingConfig.shippingEnabled &&
      shippingConfig.status === "Active"
    ) {
      shippingTypeVal = shippingConfig.shippingType || "fixed";
      estimatedDeliveryVal = shippingConfig.estimatedDelivery || "";
      shippingLabelVal = shippingConfig.shippingLabel || "Shipping";

      const isFreeShipping =
        shippingConfig.freeShippingEnabled &&
        subtotal >= (shippingConfig.freeShippingMinimum || 0);

      if (!isFreeShipping) {
        let baseShipping = 0;
        if (shippingTypeVal === "fixed") {
          baseShipping = shippingConfig.shippingCharge || 0;
        } else if (shippingTypeVal === "percentage") {
          baseShipping =
            (subtotal * (shippingConfig.shippingCharge || 0)) / 100;
          if (
            shippingConfig.maxShippingCharge > 0 &&
            baseShipping > shippingConfig.maxShippingCharge
          ) {
            baseShipping = shippingConfig.maxShippingCharge;
          }
        }

        // Apply GST if configured
        if (shippingConfig.applyGSTOnShipping) {
          shippingGSTVal =
            (baseShipping * (shippingConfig.shippingGSTRate || 0)) / 100;
        }

        shippingChargeVal = baseShipping;
        totalShippingVal = baseShipping + shippingGSTVal;
      }
    }

    shippingChargeVal = Math.round(shippingChargeVal * 100) / 100;
    shippingGSTVal = Math.round(shippingGSTVal * 100) / 100;
    totalShippingVal = Math.round(totalShippingVal * 100) / 100;

    let discountVal = 0;
    if (couponCode) {
      const coupon = await Coupon.findOne({
        code: couponCode.trim().toUpperCase(),
        isDeleted: false,
        isActive: true,
      });
      if (coupon) {
        // Date checks
        const now = new Date();
        const startOk = !coupon.startDate || now >= coupon.startDate;
        const endOk = !coupon.endDate || now <= coupon.endDate;
        const minAmountOk = subtotal >= coupon.minCartAmount;

        if (startOk && endOk && minAmountOk) {
          if (coupon.discountType === "Percentage") {
            discountVal = subtotal * (coupon.discountValue / 100);
            if (
              coupon.maxDiscountAmount &&
              discountVal > coupon.maxDiscountAmount
            ) {
              discountVal = coupon.maxDiscountAmount;
            }
          } else if (coupon.discountType === "Flat") {
            discountVal = coupon.discountValue;
            if (discountVal > subtotal) {
              discountVal = subtotal;
            }
          }
          discountVal = Math.round(discountVal * 100) / 100;
        }
      }
    }

    // Proportional Discount Allocation and Recalculated GST (Tax-Exclusive Model)
    let gstTotalVal = 0;
    if (discountVal > 0 && subtotal > 0) {
      for (const item of orderItems) {
        // Step 1: Get tax-exclusive base price
        const lineTotal = item.price * item.quantity;
        const itemBasePrice = lineTotal / (1 + item.gst / 100);
        
        // Step 2: Distribute discount proportionally based on base price ratio
        const itemDiscountShare = discountVal * (itemBasePrice / subtotal);
        
        // Step 3: Minus discount from base price
        const itemDiscountedBase = itemBasePrice - itemDiscountShare;
        
        // Step 4: Calculate GST on this new discounted base price
        const itemGST = itemDiscountedBase * (item.gst / 100);
        
        gstTotalVal += itemGST;
      }
    } else {
      gstTotalVal = gstTotal;
    }
    gstTotalVal = Math.round(gstTotalVal * 100) / 100;

    grandTotal =
      Math.round((subtotal + gstTotalVal + totalShippingVal - discountVal) * 100) /
      100;

    const order = await Order.create({
      userId,
      orderNumber,
      invoiceNumber,
      items: orderItems,
      subtotal,
      gstTotal: gstTotalVal,
      totalBulkDiscount: Math.round(totalBulkDiscount * 100) / 100,
      shippingType: shippingTypeVal,
      shippingCharge: shippingChargeVal,
      shippingGST: shippingGSTVal,
      totalShipping: totalShippingVal,
      estimatedDelivery: estimatedDeliveryVal,
      shippingLabel: shippingLabelVal,
      couponCode: couponCode || "",
      discount: discountVal,
      grandTotal,
      shippingDetails,
      invoiceSnapshot,
      paymentMethod: paymentMethod || "COD",
      paymentStatus: "Pending",
      orderStatus: "Pending",
      actualPricePaid: grandTotal,
      offerPrice: totalOfferPrice,
    });

    // Clear user cart in DB
    await Cart.deleteMany({ userId });

    // Log Activity
    try {
      const parsed = parseUAString(req.headers["user-agent"] || "");
      await UserActivity.create({
        userId,
        orderId: order._id.toString(),
        action: "ORDER_PLACED",
        deviceInfo: parsed.device,
        browserInfo: parsed.browser,
        userAgent: req.headers["user-agent"] || "",
        ipAddress:
          req.ip ||
          req.headers["x-forwarded-for"] ||
          req.socket.remoteAddress ||
          "",
      });
    } catch (actErr) {
      console.error("Failed to log activity:", actErr.message);
    }

    return sendResponse(res, 201, true, "Order placed successfully.", {
      order,
    });
  } catch (error) {
    next(error);
  }
};

export const getMyOrders = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.max(1, parseInt(req.query.limit) || 10);
    const skip = (page - 1) * limit;

    const total = await Order.countDocuments({ userId });
    const orders = await Order.find({ userId })
      .populate("items.productId", "name SKU featuredImage slug")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    return sendResponse(res, 200, true, "Orders fetched successfully.", {
      orders,
      total,
      pages: Math.ceil(total / limit),
      currentPage: page,
    });
  } catch (error) {
    next(error);
  }
};

export const getOrderById = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id)
      .populate(
        "items.productId",
        "name SKU featuredImage price discountPercentage gstPercentage status slug",
      )
      .populate("userId", "full_name company_name email mobile_number gst");

    if (!order) {
      return sendResponse(res, 404, false, "Order not found.");
    }

    // Access check (user must own order or be admin)
    const isUserOwner =
      req.user && order.userId._id.toString() === req.user._id.toString();
    const isAdminUser =
      req.admin && ["ADMIN", "SUPER_ADMIN"].includes(req.admin.role);

    if (!isUserOwner && !isAdminUser) {
      return sendResponse(res, 403, false, "Unauthorized to view this order.");
    }

    return sendResponse(res, 200, true, "Order fetched successfully.", {
      order,
    });
  } catch (error) {
    next(error);
  }
};

export const cancelOrder = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) {
      return sendResponse(res, 404, false, "Order not found.");
    }

    // Access check (user must own order or be admin)
    const isUserOwner =
      req.user && order.userId.toString() === req.user._id.toString();
    const isAdminUser =
      req.admin && ["ADMIN", "SUPER_ADMIN"].includes(req.admin.role);

    if (!isUserOwner && !isAdminUser) {
      return sendResponse(
        res,
        403,
        false,
        "Unauthorized to cancel this order.",
      );
    }

    if (order.orderStatus === "Cancelled") {
      return sendResponse(res, 400, false, "Order is already cancelled.");
    }

    if (["Shipped", "Delivered"].includes(order.orderStatus)) {
      return sendResponse(
        res,
        400,
        false,
        `Order cannot be cancelled as it is already ${order.orderStatus}.`,
      );
    }

    order.orderStatus = "Cancelled";
    await order.save();

    // Restock items in inventory
    for (const item of order.items) {
      const product = await Product.findById(item.productId);
      if (product) {
        const prevStock = product.stock;
        product.stock += item.quantity;
        await product.save();

        await Inventory.create({
          productId: product._id,
          sku: product.SKU,
          previousStock: prevStock,
          currentStock: product.stock,
          quantityChanged: item.quantity,
          movementType: "ORDER_CANCELLED",
          reason: `Restored from cancelled order ${order.orderNumber}.`,
          updatedBy: req.admin ? req.admin._id : undefined,
        });
      }
    }

    // Log cancellation activity
    try {
      const parsed = parseUAString(req.headers["user-agent"] || "");
      await UserActivity.create({
        userId: order.userId,
        orderId: order._id.toString(),
        action: "ORDER_CANCELLED",
        deviceInfo: parsed.device,
        browserInfo: parsed.browser,
        userAgent: req.headers["user-agent"] || "",
        ipAddress:
          req.ip ||
          req.headers["x-forwarded-for"] ||
          req.socket.remoteAddress ||
          "",
      });
    } catch (actErr) {
      console.error("Failed to log cancellation:", actErr.message);
    }

    return sendResponse(res, 200, true, "Order cancelled successfully.", {
      order,
    });
  } catch (error) {
    next(error);
  }
};

export const getOrders = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.max(1, parseInt(req.query.limit) || 10);
    const skip = (page - 1) * limit;
    const { status, search } = req.query;

    let query = {};

    // 1. Status Filter
    if (status && status !== "All") {
      query.orderStatus = status;
    }

    // 2. Search Query (matches orderNumber, invoiceNumber, customer name, company name)
    if (search && search.trim()) {
      const searchRegex = new RegExp(search.trim(), "i");
      query.$or = [
        { orderNumber: searchRegex },
        { invoiceNumber: searchRegex },
        { "shippingDetails.fullName": searchRegex },
        { "shippingDetails.companyName": searchRegex },
      ];
    }

    // Run pagination query and database-wide stats query in parallel
    const [total, orders, globalSalesAgg, statusCountsAgg] = await Promise.all([
      Order.countDocuments(query),
      Order.find(query)
        .populate("userId", "full_name company_name email mobile_number")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      // Aggregate revenue of all active orders (exclude Cancelled)
      Order.aggregate([
        { $match: { orderStatus: { $ne: "Cancelled" } } },
        { $group: { _id: null, total: { $sum: "$grandTotal" } } },
      ]),
      // Aggregate counts of all order statuses in database
      Order.aggregate([
        {
          $group: {
            _id: "$orderStatus",
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const totalSales = globalSalesAgg[0]?.total || 0;

    // Build the dynamic stats object initialized to 0
    const stats = {
      totalSales,
      Pending: 0,
      Confirmed: 0,
      Processing: 0,
      Packed: 0,
      Shipped: 0,
      Delivered: 0,
      Cancelled: 0,
    };

    // Populate counts from DB aggregation results
    statusCountsAgg.forEach((item) => {
      const statusKey = item._id || "Pending";
      if (stats[statusKey] !== undefined) {
        stats[statusKey] = item.count;
      }
    });

    return sendResponse(res, 200, true, "All orders fetched successfully.", {
      orders,
      total,
      pages: Math.ceil(total / limit),
      currentPage: page,
      stats,
    });
  } catch (error) {
    next(error);
  }
};

export const updateOrderStatus = async (req, res, next) => {
  try {
    const { orderStatus, paymentStatus } = req.body;
    const order = await Order.findById(req.params.id);
    if (!order) {
      return sendResponse(res, 404, false, "Order not found.");
    }

    // Handle cancellation transitions from admin panel
    if (orderStatus === "Cancelled" && order.orderStatus !== "Cancelled") {
      // Restock items in inventory
      for (const item of order.items) {
        const product = await Product.findById(item.productId);
        if (product) {
          const prevStock = product.stock;
          product.stock += item.quantity;
          await product.save();

          await Inventory.create({
            productId: product._id,
            sku: product.SKU,
            previousStock: prevStock,
            currentStock: product.stock,
            quantityChanged: item.quantity,
            movementType: "ORDER_CANCELLED",
            reason: `Restored on admin cancellation of order ${order.orderNumber}.`,
            updatedBy: req.admin ? req.admin._id : undefined,
          });
        }
      }
    }

    if (orderStatus) order.orderStatus = orderStatus;
    if (paymentStatus) order.paymentStatus = paymentStatus;

    await order.save();
    return sendResponse(res, 200, true, "Order status updated successfully.", {
      order,
    });
  } catch (error) {
    next(error);
  }
};
