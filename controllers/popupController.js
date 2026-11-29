import Popup from '../models/Popup.js';

// @desc    Create a new popup
// @route   POST /api/popups
// @access  Private/Admin
export const createPopup = async (req, res) => {
  try {
    const {
      title,
      description,
      ctaText,
      ctaUrl,
      displayPages,
      triggerType,
      delaySeconds,
      repeatFrequency,
      repeatCustomSeconds,
      maxDisplaysPerSession,
      priority,
      animation,
      popupSize,
      showCloseButton,
      closeOnOverlayClick,
      closeOnEsc,
      disableBackgroundScroll,
      startDate,
      endDate,
      status
    } = req.body;

    const popupData = {
      title,
      description,
      ctaText,
      ctaUrl,
      displayPages: displayPages ? (Array.isArray(displayPages) ? displayPages : JSON.parse(displayPages)) : ['Entire Website'],
      triggerType,
      delaySeconds: Number(delaySeconds) || 0,
      repeatFrequency,
      repeatCustomSeconds: Number(repeatCustomSeconds) || 0,
      maxDisplaysPerSession: Number(maxDisplaysPerSession) || 1,
      priority: Number(priority) || 1,
      animation,
      popupSize,
      showCloseButton: showCloseButton !== 'false',
      closeOnOverlayClick: closeOnOverlayClick !== 'false',
      closeOnEsc: closeOnEsc !== 'false',
      disableBackgroundScroll: disableBackgroundScroll !== 'false',
      startDate: startDate || Date.now(),
      endDate,
      status,
      createdBy: req.admin?.name || 'Admin'
    };

    if (req.files && req.files.desktopImage && req.files.desktopImage.length > 0) {
      popupData.desktopImage = `/uploads/${req.files.desktopImage[0].filename}`;
    } else if (req.body.desktopImage) {
      popupData.desktopImage = req.body.desktopImage;
    } else {
      return res.status(400).json({ success: false, message: 'Desktop image is required' });
    }

    if (req.files && req.files.mobileImage && req.files.mobileImage.length > 0) {
      popupData.mobileImage = `/uploads/${req.files.mobileImage[0].filename}`;
    } else if (req.body.mobileImage) {
      popupData.mobileImage = req.body.mobileImage;
    }

    const popup = await Popup.create(popupData);
    res.status(201).json({ success: true, data: popup });
  } catch (error) {
    console.error('Error creating popup:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get all popups (Admin)
// @route   GET /api/popups
// @access  Private/Admin
export const getPopups = async (req, res) => {
  try {
    const popups = await Popup.find({ isDeleted: false }).sort({ createdAt: -1 });
    res.status(200).json({ success: true, data: popups });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get single popup
// @route   GET /api/popups/:id
// @access  Private/Admin
export const getPopupById = async (req, res) => {
  try {
    const popup = await Popup.findById(req.params.id);
    if (!popup || popup.isDeleted) {
      return res.status(404).json({ success: false, message: 'Popup not found' });
    }
    res.status(200).json({ success: true, data: popup });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update popup
// @route   PUT /api/popups/:id
// @access  Private/Admin
export const updatePopup = async (req, res) => {
  try {
    let popup = await Popup.findById(req.params.id);
    if (!popup || popup.isDeleted) {
      return res.status(404).json({ success: false, message: 'Popup not found' });
    }

    const updates = { ...req.body, updatedBy: req.admin?.name || 'Admin' };

    if (updates.displayPages && typeof updates.displayPages === 'string') {
        updates.displayPages = JSON.parse(updates.displayPages);
    }

    if (req.files && req.files.desktopImage && req.files.desktopImage.length > 0) {
      updates.desktopImage = `/uploads/${req.files.desktopImage[0].filename}`;
    }
    if (req.files && req.files.mobileImage && req.files.mobileImage.length > 0) {
      updates.mobileImage = `/uploads/${req.files.mobileImage[0].filename}`;
    }

    popup = await Popup.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    res.status(200).json({ success: true, data: popup });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Soft delete popup
// @route   DELETE /api/popups/:id
// @access  Private/Admin
export const deletePopup = async (req, res) => {
  try {
    const popup = await Popup.findByIdAndUpdate(req.params.id, { isDeleted: true, status: 'Inactive', updatedBy: req.admin?.name || 'Admin' }, { new: true });
    if (!popup) {
      return res.status(404).json({ success: false, message: 'Popup not found' });
    }
    res.status(200).json({ success: true, message: 'Popup deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update popup status
// @route   PATCH /api/popups/:id/status
// @access  Private/Admin
export const updatePopupStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const popup = await Popup.findByIdAndUpdate(req.params.id, { status, updatedBy: req.admin?.name || 'Admin' }, { new: true });
    if (!popup || popup.isDeleted) {
      return res.status(404).json({ success: false, message: 'Popup not found' });
    }
    res.status(200).json({ success: true, data: popup });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get active popup for a specific page (User facing)
// @route   GET /api/popups/active?page=home
// @access  Public
export const getActivePopup = async (req, res) => {
  try {
    const { page } = req.query;
    const currentDate = new Date();

    const query = {
      isDeleted: false,
      status: 'Active',
      startDate: { $lte: currentDate },
      $or: [
        { endDate: { $gte: currentDate } },
        { endDate: null },
        { endDate: { $exists: false } }
      ]
    };

    if (page) {
        query.displayPages = { $in: [page, 'Entire Website'] };
    } else {
        query.displayPages = { $in: ['Entire Website'] };
    }

    // Find all matching popups, sort by priority (lower number = higher priority), and return the first one
    const popups = await Popup.find(query).sort({ priority: 1 });
    
    if (!popups || popups.length === 0) {
      return res.status(200).json({ success: true, data: null });
    }

    res.status(200).json({ success: true, data: popups[0] });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Track popup view
// @route   POST /api/popups/:id/view
// @access  Public
export const trackView = async (req, res) => {
  try {
    await Popup.findByIdAndUpdate(req.params.id, { $inc: { views: 1 } });
    res.status(200).json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Track popup click
// @route   POST /api/popups/:id/click
// @access  Public
export const trackClick = async (req, res) => {
  try {
    await Popup.findByIdAndUpdate(req.params.id, { $inc: { clicks: 1 } });
    res.status(200).json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Track popup close
// @route   POST /api/popups/:id/close
// @access  Public
export const trackClose = async (req, res) => {
  try {
    await Popup.findByIdAndUpdate(req.params.id, { $inc: { closes: 1 } });
    res.status(200).json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
