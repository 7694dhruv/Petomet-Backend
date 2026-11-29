import Notification from '../models/Notification.js';

const sendResponse = (res, statusCode, success, message, data = {}) => {
  return res.status(statusCode).json({
    success,
    message,
    ...data
  });
};

export const createNotification = async (req, res, next) => {
  try {
    const { userId, adminId, title, message, type } = req.body;
    if (!title || !message) {
      return sendResponse(res, 400, false, 'Title and message are required.');
    }

    const notification = await Notification.create({
      userId: userId || null,
      adminId: adminId || null,
      title: title.trim(),
      message: message.trim(),
      type: type || 'general'
    });

    return sendResponse(res, 201, true, 'Notification dispatched successfully.', { notification });
  } catch (error) {
    next(error);
  }
};

export const getMyNotifications = async (req, res, next) => {
  try {
    const query = {};
    if (req.user) {
      // User targeted or global notifications
      query.$or = [
        { userId: req.user._id },
        { userId: null, adminId: null }
      ];
    } else if (req.admin) {
      // Admin targeted notifications
      query.$or = [
        { adminId: req.admin._id },
        { adminId: null, userId: null }
      ];
    } else {
      return sendResponse(res, 401, false, 'Authentication required.');
    }

    const notifications = await Notification.find(query).sort({ createdAt: -1 }).limit(50);
    return sendResponse(res, 200, true, 'Notifications fetched successfully.', { notifications });
  } catch (error) {
    next(error);
  }
};

export const markAsRead = async (req, res, next) => {
  try {
    const query = { _id: req.params.id };
    if (req.user) {
      query.$or = [{ userId: req.user._id }, { userId: null }];
    } else if (req.admin) {
      query.$or = [{ adminId: req.admin._id }, { adminId: null }];
    }

    const notification = await Notification.findOne(query);
    if (!notification) {
      return sendResponse(res, 404, false, 'Notification not found.');
    }

    notification.isRead = true;
    await notification.save();

    return sendResponse(res, 200, true, 'Notification marked as read successfully.', { notification });
  } catch (error) {
    next(error);
  }
};

export const deleteNotification = async (req, res, next) => {
  try {
    const query = { _id: req.params.id };
    if (req.user) {
      query.userId = req.user._id;
    } else if (req.admin) {
      query.adminId = req.admin._id;
    }

    const deleted = await Notification.findOneAndDelete(query);
    if (!deleted) {
      return sendResponse(res, 404, false, 'Notification not found or access denied.');
    }

    return sendResponse(res, 200, true, 'Notification deleted successfully.');
  } catch (error) {
    next(error);
  }
};
