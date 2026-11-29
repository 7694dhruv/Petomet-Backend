import mongoose from 'mongoose';
import bcrypt from 'bcrypt';

const userSchema = new mongoose.Schema(
  {
    full_name: {
      type: String,
      required: true,
      trim: true
    },
    company_name: {
      type: String,
      required: false,
      trim: true
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    country_code: {
      type: String,
      default: "+91"
    },
    mobile_number: {
      type: Number,
      required: function () {
        return this.authProvider === 'local';
      }
    },
    registered_address: {
      type: String,
      required: false
    },
    // password: {
    //   type: String,
    //   required: function () {
    //     return this.authProvider === 'local';
    //   }
    // },
    gst: {
      type: String,
      unique: true,
      trim: true,
      // default: ""
    },
    googleId: {
      type: String,
      default: null
    },
    authProvider: {
      type: String,
      enum: ["local", "google", "both"],
      default: "local"
    },
    avatar: {
      type: String
    },
    company_logo: {
      type: String
    },
    is_email_verified: {
      type: Boolean,
      default: false
    },
    is_mobile_verified: {
      type: Boolean,
      default: false
    },
    isActive: {
      type: Boolean,
      default: true
    },
    isDeleted: {
      type: Boolean,
      default: false
    },
    deletedAt: {
      type: Date,
      default: null
    },
    deletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      default: null
    },
    // OTP fields
    otp: {
      type: String
    },
    otpExpires: {
      type: Date
    },
    otpAttempts: {
      type: Number,
      default: 0
    }
  },
  {
    timestamps: true
  }
);

// Hash password before saving
// userSchema.pre('save', async function (next) {
//   if (!this.isModified('password')) return next();
//   try {
//     const salt = await bcrypt.genSalt(10);
//     this.password = await bcrypt.hash(this.password, salt);
//     next();
//   } catch (error) {
//     next(error);
//   }
// });

// Compare password method
// userSchema.methods.comparePassword = async function (enteredPassword) {
//   return await bcrypt.compare(enteredPassword, this.password);
// };

// Compare OTP method
userSchema.methods.compareOtp = async function (enteredOtp) {
  if (!this.otp) return false;
  return await bcrypt.compare(enteredOtp, this.otp);
};

const User = mongoose.model('User', userSchema);
export default User;
