import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
  {
    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin'
    },
    adminEmail: {
      type: String,
      required: true
    },
    adminName: {
      type: String
    },
    action: {
      type: String,
      required: true // e.g., 'LOGIN_ATTEMPT', 'LOGIN_SUCCESS', 'OTP_VERIFY_FAILED', 'LOGOUT', 'PASSWORD_CHANGE', 'PROFILE_UPDATE', 'ADMIN_CREATED'
    },
    actionType: {
      type: String
    },
    productName: {
      type: String
    },
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product'
    },
    adminRole: {
      type: String
    },
    details: {
      type: String
    },
    ipAddress: {
      type: String
    },
    userAgent: {
      type: String
    }
  },
  {
    timestamps: true
  }
);

const AuditLog = mongoose.model('AuditLog', auditLogSchema);
export default AuditLog;
