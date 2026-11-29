import mongoose from 'mongoose';
import BulkOrder from '../models/BulkOrder.js';
import Product from '../models/Product.js';
import Notification from '../models/Notification.js';
import Admin from '../models/Admin.js';
import { sendEmail } from '../utils/sendEmail.js';

// Create a bulk order inquiry
export const createBulkOrder = async (req, res, next) => {
  try {
    const {
      productId,
      fullName,
      companyName,
      email,
      mobileNumber,
      quantity,
      deliveryLocation,
      expectedDeliveryDate,
      gstNumber,
      additionalRequirements
    } = req.body;

    // 1. Basic Required fields validation
    if (!productId || !fullName || !companyName || !email || !mobileNumber || !quantity || !deliveryLocation) {
      return res.status(400).json({ message: 'All required fields must be provided.' });
    }

    // 2. Email format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ message: 'Please provide a valid email address.' });
    }

    // 3. Mobile format validation (must be numeric digits, minimum 10 digits)
    const mobileClean = mobileNumber.replace(/\D/g, '');
    if (mobileClean.length < 10) {
      return res.status(400).json({ message: 'Please provide a valid mobile number (at least 10 digits).' });
    }

    // 4. Check if product exists and meets minimum bulk quantity
    const product = await Product.findOne({ _id: productId, isDeleted: false });
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }

    if (!product.isBulkOrderAvailable) {
      return res.status(400).json({ message: 'Bulk ordering is not enabled for this product.' });
    }

    const qtyNum = parseInt(quantity);
    if (isNaN(qtyNum) || qtyNum < product.minimumBulkQuantity) {
      return res.status(400).json({
        message: `Quantity must be greater than or equal to the minimum bulk quantity of ${product.minimumBulkQuantity} units.`
      });
    }

    // 5. Prevent duplicate submissions within a short time window (2 minutes)
    const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000);
    const existingInquiry = await BulkOrder.findOne({
      productId,
      email: email.toLowerCase(),
      status: 'Pending',
      isDeleted: false,
      createdAt: { $gte: twoMinutesAgo }
    });

    if (existingInquiry) {
      return res.status(429).json({
        message: 'You have already submitted a bulk inquiry for this product. Please wait a few moments before trying again.'
      });
    }

    // 6. Set B2C optional user ID if authenticated
    const userId = req.user ? req.user._id : null;

    // 7. Save bulk order
    const bulkOrder = await BulkOrder.create({
      productId,
      userId,
      fullName: fullName.trim(),
      companyName: companyName.trim(),
      email: email.toLowerCase().trim(),
      mobileNumber: mobileNumber.trim(),
      quantity: qtyNum,
      deliveryLocation: deliveryLocation.trim(),
      gstNumber: gstNumber ? gstNumber.trim() : '',
      expectedDeliveryDate: expectedDeliveryDate ? new Date(expectedDeliveryDate) : null,
      additionalRequirements: additionalRequirements ? additionalRequirements.trim() : '',
      status: 'Pending'
    });

    // 8. Create B2C customer notification (if logged in)
    if (userId) {
      await Notification.create({
        userId,
        title: 'Bulk Order Inquiry Submitted',
        message: 'Your bulk order request has been submitted successfully. Our sales team will contact you shortly.',
        type: 'general'
      });
    }

        // 9. Create admin system notification
    await Notification.create({
      adminId: null,
      title: 'New Bulk Order Request',
      message: 'New Bulk Order Request Received.',
      type: 'admin'
    });

    // 10. Send Confirmation Emails (Customer & Admin Alert)
    try {
      // A. Send confirmation email to the Customer
      await sendEmail({
        to: email,
        subject: 'Bulk Inquiry Received - Solyug Energy',
        text: `Hello ${fullName},\n\nWe have received your bulk order inquiry for ${quantity} units of ${product.name} (SKU: ${product.SKU}).\n\nOur team will review your request and get back to you shortly.\n\nThank you,\nSolyug Energy Team`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 8px;">
            <h2 style="color: #2563eb; font-size: 20px; border-bottom: 2px solid #3b82f6; padding-bottom: 8px;">Bulk Inquiry Received</h2>
            <p>Hello <strong>${fullName}</strong>,</p>
            <p>Thank you for reaching out to Solyug Energy. We have successfully received your bulk order inquiry details:</p>
            
            <table style="width: 100%; border-collapse: collapse; margin-top: 15px; margin-bottom: 15px;">
              <tr style="background-color: #f9fafb;">
                <td style="padding: 8px 12px; border: 1px solid #e5e7eb; font-weight: bold; width: 40%;">Product:</td>
                <td style="padding: 8px 12px; border: 1px solid #e5e7eb;">${product.name} (SKU: ${product.SKU})</td>
              </tr>
              <tr>
                <td style="padding: 8px 12px; border: 1px solid #e5e7eb; font-weight: bold;">Inquiry Quantity:</td>
                <td style="padding: 8px 12px; border: 1px solid #e5e7eb;">${quantity} units</td>
              </tr>
              <tr style="background-color: #f9fafb;">
                <td style="padding: 8px 12px; border: 1px solid #e5e7eb; font-weight: bold;">Company Name:</td>
                <td style="padding: 8px 12px; border: 1px solid #e5e7eb;">${companyName}</td>
              </tr>
              <tr>
                <td style="padding: 8px 12px; border: 1px solid #e5e7eb; font-weight: bold;">Delivery Location:</td>
                <td style="padding: 8px 12px; border: 1px solid #e5e7eb;">${deliveryLocation}</td>
              </tr>
            </table>

            <p>Our sales department is currently reviewing your requirements and will contact you within 24-48 business hours with a formal pricing quote.</p>
            
            <p style="margin-top: 30px; border-top: 1px solid #e5e7eb; padding-top: 15px; font-size: 11px; color: #6b7280; text-align: center;">
              This is an automated confirmation email. Please do not reply directly to this address.
            </p>
          </div>
        `
      });

      // B. Send alert email to Admin
      const adminEmail = process.env.EMAIL_USER; // Default system inbox
      if (adminEmail) {
        await sendEmail({
          to: adminEmail,
          subject: `ALERT: New Bulk Inquiry from ${companyName}`,
          text: `A new bulk order inquiry has been submitted by ${fullName} from ${companyName}.\n\nProduct: ${product.name}\nQuantity: ${quantity}\nContact: ${email} / ${mobileNumber}\nLocation: ${deliveryLocation}`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #f3f4f6; border-radius: 8px; background-color: #f9fafb;">
              <h2 style="color: #dc2626; font-size: 20px; margin-top: 0;">New Bulk Inquiry Alert</h2>
              <p>A customer has requested bulk pricing. Details below:</p>
              
              <table style="width: 100%; border-collapse: collapse; margin-top: 15px; background-color: #ffffff; border: 1px solid #e5e7eb; border-radius: 6px;">
                <tr>
                  <td style="padding: 10px 14px; border: 1px solid #e5e7eb; font-weight: bold; width: 35%;">Client Name:</td>
                  <td style="padding: 10px 14px; border: 1px solid #e5e7eb;">${fullName}</td>
                </tr>
                <tr style="background-color: #f9fafb;">
                  <td style="padding: 10px 14px; border: 1px solid #e5e7eb; font-weight: bold;">Company:</td>
                  <td style="padding: 10px 14px; border: 1px solid #e5e7eb;">${companyName}</td>
                </tr>
                <tr>
                  <td style="padding: 10px 14px; border: 1px solid #e5e7eb; font-weight: bold;">Product:</td>
                  <td style="padding: 10px 14px; border: 1px solid #e5e7eb;">${product.name} (SKU: ${product.SKU})</td>
                </tr>
                <tr style="background-color: #f9fafb;">
                  <td style="padding: 10px 14px; border: 1px solid #e5e7eb; font-weight: bold;">Quantity:</td>
                  <td style="padding: 10px 14px; border: 1px solid #e5e7eb;">${quantity} units</td>
                </tr>
                <tr>
                  <td style="padding: 10px 14px; border: 1px solid #e5e7eb; font-weight: bold;">Contact Info:</td>
                  <td style="padding: 10px 14px; border: 1px solid #e5e7eb;">${email} / ${mobileNumber}</td>
                </tr>
                <tr style="background-color: #f9fafb;">
                  <td style="padding: 10px 14px; border: 1px solid #e5e7eb; font-weight: bold;">Location:</td>
                  <td style="padding: 10px 14px; border: 1px solid #e5e7eb;">${deliveryLocation}</td>
                </tr>
                ${gstNumber ? `<tr><td style="padding: 10px 14px; border: 1px solid #e5e7eb; font-weight: bold;">GST Number:</td><td style="padding: 10px 14px; border: 1px solid #e5e7eb;">${gstNumber}</td></tr>` : ''}
              </table>
              <p style="margin-top: 20px; font-size: 13px; color: #4b5563;">
                Please log into the Admin Dashboard to assign a sales manager or respond with a quote.
              </p>
            </div>
          `
        });
      }
    } catch (mailErr) {
      // Caught inside block to prevent mail server failures from blocking order storage
      console.error('Failed to send bulk order alert emails:', mailErr.message);
    }

    return res.status(201).json({
      success: true,
      message: 'Your bulk order request has been submitted successfully. Our sales team will contact you shortly.',
      bulkOrder
    });


    return res.status(201).json({
      success: true,
      message: 'Your bulk order request has been submitted successfully. Our sales team will contact you shortly.',
      bulkOrder
    });
  } catch (error) {
    next(error);
  }
};

// Retrieve bulk order inquiries (Admin only)
export const getBulkOrders = async (req, res, next) => {
  try {
    const {
      search,
      status,
      page = 1,
      limit = 10
    } = req.query;

    const query = { isDeleted: false };

    // Apply status filter
    if (status && status !== 'All') {
      query.status = status;
    }

    // Apply search filter (customer name, company name, email, mobile, or product SKU/name)
    if (search && search.trim()) {
      const searchRegex = new RegExp(search.trim(), 'i');
      
      // Let's find products matching the search to query their ObjectIds
      const matchingProducts = await Product.find({
        $or: [
          { name: searchRegex },
          { SKU: searchRegex }
        ]
      }).select('_id');
      const productIds = matchingProducts.map(p => p._id);

      query.$or = [
        { fullName: searchRegex },
        { companyName: searchRegex },
        { email: searchRegex },
        { mobileNumber: searchRegex },
        { productId: { $in: productIds } }
      ];
    }

    const limitNum = parseInt(limit);
    const skip = (parseInt(page) - 1) * limitNum;

    const total = await BulkOrder.countDocuments(query);
    const inquiries = await BulkOrder.find(query)
      .populate('productId', 'name SKU featuredImage sellingPrice price')
      .populate('userId', 'full_name email')
      .populate('assignedTo', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum);

    const pages = Math.ceil(total / limitNum);

    return res.status(200).json({
      success: true,
      inquiries,
      total,
      pages,
      currentPage: parseInt(page)
    });
  } catch (error) {
    next(error);
  }
};

// Retrieve a single bulk order inquiry (Admin only)
export const getBulkOrderById = async (req, res, next) => {
  try {
    const inquiry = await BulkOrder.findOne({ _id: req.params.id, isDeleted: false })
      .populate('productId', 'name SKU featuredImage sellingPrice price')
      .populate('userId', 'full_name email')
      .populate('assignedTo', 'name email');

    if (!inquiry) {
      return res.status(404).json({ message: 'Bulk order inquiry not found.' });
    }

    return res.status(200).json({ success: true, inquiry });
  } catch (error) {
    next(error);
  }
};

// Edit status (Admin only)
export const updateBulkOrderStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    const validStatuses = ['Pending', 'Contacted', 'Quoted', 'Approved', 'Rejected', 'Completed'];
    
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ message: 'Invalid bulk order status.' });
    }

    const inquiry = await BulkOrder.findOne({ _id: req.params.id, isDeleted: false });
    if (!inquiry) {
      return res.status(404).json({ message: 'Bulk order inquiry not found.' });
    }

    inquiry.status = status;
    await inquiry.save();

    return res.status(200).json({
      success: true,
      message: `Status updated to ${status} successfully.`,
      inquiry
    });
  } catch (error) {
    next(error);
  }
};

// Assign admin (Admin only)
export const assignBulkOrderAdmin = async (req, res, next) => {
  try {
    const { adminId } = req.body;

    const inquiry = await BulkOrder.findOne({ _id: req.params.id, isDeleted: false });
    if (!inquiry) {
      return res.status(404).json({ message: 'Bulk order inquiry not found.' });
    }

    if (adminId) {
      const adminExists = await Admin.findById(adminId);
      if (!adminExists) {
        return res.status(404).json({ message: 'Admin user not found.' });
      }
      inquiry.assignedTo = adminId;
    } else {
      inquiry.assignedTo = null;
    }

    await inquiry.save();
    
    const populated = await BulkOrder.findById(inquiry._id)
      .populate('productId', 'name SKU')
      .populate('assignedTo', 'name email');

    return res.status(200).json({
      success: true,
      message: adminId ? `Inquiry assigned to ${populated.assignedTo.name}.` : 'Inquiry unassigned.',
      inquiry: populated
    });
  } catch (error) {
    next(error);
  }
};

// Add note (Admin only)
export const addBulkOrderNote = async (req, res, next) => {
  try {
    const { text } = req.body;
    if (!text || !text.trim()) {
      return res.status(400).json({ message: 'Note text cannot be empty.' });
    }

    const inquiry = await BulkOrder.findOne({ _id: req.params.id, isDeleted: false });
    if (!inquiry) {
      return res.status(404).json({ message: 'Bulk order inquiry not found.' });
    }

    inquiry.notes.push({
      text: text.trim(),
      adminId: req.admin._id,
      adminName: req.admin.name
    });

    await inquiry.save();

    return res.status(200).json({
      success: true,
      message: 'Note added successfully.',
      notes: inquiry.notes
    });
  } catch (error) {
    next(error);
  }
};

// Soft delete bulk order inquiry (Admin only)
export const deleteBulkOrder = async (req, res, next) => {
  try {
    const inquiry = await BulkOrder.findOne({ _id: req.params.id, isDeleted: false });
    if (!inquiry) {
      return res.status(404).json({ message: 'Bulk order inquiry not found.' });
    }

    inquiry.isDeleted = true;
    await inquiry.save();

    return res.status(200).json({
      success: true,
      message: 'Inquiry deleted successfully (soft delete).'
    });
  } catch (error) {
    next(error);
  }
};

// Get bulk orders statistics (Admin only)
export const getBulkOrderStats = async (req, res, next) => {
  try {
    const totalBulkOrders = await BulkOrder.countDocuments({ isDeleted: false });
    const pendingBulkOrders = await BulkOrder.countDocuments({ isDeleted: false, status: 'Pending' });
    const approvedBulkOrders = await BulkOrder.countDocuments({ isDeleted: false, status: 'Approved' });
    const rejectedBulkOrders = await BulkOrder.countDocuments({ isDeleted: false, status: 'Rejected' });

    // Monthly Bulk Orders calculation (orders created in the current calendar month)
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthlyBulkOrders = await BulkOrder.countDocuments({
      isDeleted: false,
      createdAt: { $gte: startOfMonth }
    });

    return res.status(200).json({
      success: true,
      stats: {
        totalBulkOrders,
        pendingBulkOrders,
        approvedBulkOrders,
        rejectedBulkOrders,
        monthlyBulkOrders
      }
    });
  } catch (error) {
    next(error);
  }
};
