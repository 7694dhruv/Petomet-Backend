import mongoose from 'mongoose';

const sessionSchema = new mongoose.Schema({
  adminId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Admin',
    required: true
  },
  ipAddress: {
    type: String,
    required: true
  },
  deviceInfo: {
    type: String,
    required: true
  },
  isActive: {
    type: Boolean,
    default: true
  },
  loggedOutAt: {
    type: Date
  },
  refreshTokenHash: {
    type: String
  },
  expiresAt: {
    type: Date,
    required: true
  }
}, {
  timestamps: true // This will store `createdAt` as Session Creation Time
});

const Session = mongoose.models.Session || mongoose.model('Session', sessionSchema);
export default Session;
