import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null // null implies general/all users or system-wide notification
    },
    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
      default: null // null if not specifically targeted for an admin
    },
    title: {
      type: String,
      required: [true, 'Notification title is required.'],
      trim: true
    },
    message: {
      type: String,
      required: [true, 'Notification message is required.'],
      trim: true
    },
    type: {
      type: String,
      enum: ['email', 'order', 'admin', 'general'],
      required: true,
      default: 'general'
    },
    isRead: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true
  }
);

const Notification = mongoose.models.Notification || mongoose.model('Notification', notificationSchema);
export default Notification;
