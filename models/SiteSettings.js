import mongoose from 'mongoose';

const siteSettingsSchema = new mongoose.Schema(
  {
    // Receiver Email (Admin Email where contact inquiries arrive)
    contactReceiverEmail: {
      type: String,
      default: 'design@solyugenergy.com'
    },
    // Auto-Reply Subject to User
    contactAutoReplySubject: {
      type: String,
      default: 'We received your inquiry - Solyug Energy'
    },
    // Auto-Reply Message Body to User
    contactAutoReplyBody: {
      type: String,
      default: `Hi {name},

Thank you for contacting Solyug Energy!
We have successfully received your inquiry regarding "{subject}".

Our solar consultants are reviewing your details and will get back to you within 24 business hours.

Here is a copy of your message:
{message}

Best Regards,
The Solyug Energy Team`
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin'
    }
  },
  { timestamps: true }
);

const SiteSettings = mongoose.models.SiteSettings || mongoose.model('SiteSettings', siteSettingsSchema);
export default SiteSettings;
