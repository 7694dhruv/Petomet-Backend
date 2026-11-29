import SiteSettings from '../models/SiteSettings.js';

// Get Settings 
export const getSiteSettings = async (req, res, next) => {
  try {
    let settings = await SiteSettings.findOne();
    if (!settings) {
      settings = await SiteSettings.create({});
    }
    return res.status(200).json({ success: true, settings });
  } catch (error) {
    next(error);
  }
};

// Update Settings 
export const updateSiteSettings = async (req, res, next) => {
  try {
    const { contactReceiverEmail, contactAutoReplySubject, contactAutoReplyBody } = req.body;
    let settings = await SiteSettings.findOne();

    if (!settings) {
      settings = new SiteSettings({
        contactReceiverEmail,
        contactAutoReplySubject,
        contactAutoReplyBody,
        updatedBy: req.user?._id
      });
    } else {
      if (contactReceiverEmail !== undefined) settings.contactReceiverEmail = contactReceiverEmail;
      if (contactAutoReplySubject !== undefined) settings.contactAutoReplySubject = contactAutoReplySubject;
      if (contactAutoReplyBody !== undefined) settings.contactAutoReplyBody = contactAutoReplyBody;
      settings.updatedBy = req.user?._id;
    }

    await settings.save();
    return res.status(200).json({ success: true, message: 'Settings saved successfully', settings });
  } catch (error) {
    next(error);
  }
};
