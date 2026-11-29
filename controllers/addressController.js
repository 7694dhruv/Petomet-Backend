import Address from '../models/Address.js';
import User from "../models/User.js";

const sendResponse = (res, statusCode, success, message, data = {}) => {
  return res.status(statusCode).json({
    success,
    message,
    ...data
  });
};

export const createAddress = async (req, res, next) => {
  try {
    const { type, address, isDefault } = req.body;
    const userId = req.user._id;

    // 1. Address required
    if (!address || !address.trim()) {
      return sendResponse(
        res,
        400,
        false,
        "Address content is required."
      );
    }

    // 2. Parse address JSON
    let parsedAddress;

    try {
      parsedAddress = JSON.parse(address);
    } catch (error) {
      return sendResponse(
        res,
        400,
        false,
        "Invalid address format."
      );
    }

    // 3. Get GST
    const gst = parsedAddress.gstNumber?.trim().toUpperCase();

    if (!gst) {
      return sendResponse(
        res,
        400,
        false,
        "GST Number is required."
      );
    }

    // 4. GST format validation
    const gstRegex =
      /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

    if (!gstRegex.test(gst)) {
      return sendResponse(
        res,
        400,
        false,
        "Invalid GST Number."
      );
    }

    // 5. Check GST belongs to another user
    const gstExists = await User.findOne({
      gst: gst,
      _id: { $ne: userId }
    });

    if (gstExists) {
      return sendResponse(
        res,
        400,
        false,
        "A company with this GST number already exists."
      );
    }

    // GST validation successful
    // Ab iske baad hi database me changes karo

    const addressType = type || "Shipping";

    const defaultState =
      isDefault === true || isDefault === "true";

    // 6. Update other default addresses
    if (defaultState) {
      await Address.updateMany(
        {
          userId,
          type: addressType
        },
        {
          isDefault: false
        }
      );
    }

    // 7. NOW create address
    const newAddress = await Address.create({
      userId,
      type: addressType,
      address: address.trim(),
      isDefault: defaultState
    });

    // 8. Update GST in User
    await User.findByIdAndUpdate(
      userId,
      {
        $set: {
          gst: gst
        }
      }
    );

     // Sync this new GST to all other existing addresses of this user
    try {
      const otherAddresses = await Address.find({ userId, _id: { $ne: newAddress._id } });
      for (const addr of otherAddresses) {
        try {
          const parsed = JSON.parse(addr.address);
          parsed.gstNumber = gst;
          addr.address = JSON.stringify(parsed);
          await addr.save();
        } catch (jsonErr) {
          console.error("Error parsing address JSON in createAddress sync:", jsonErr.message);
        }
      }
    } catch (syncErr) {
      console.error("Failed to sync GST with existing addresses:", syncErr.message);
    }

    // 9. Success response
    return sendResponse(
      res,
      201,
      true,
      "Address created successfully.",
      {
        address: newAddress
      }
    );

  } catch (error) {
    next(error);
  }

  try {
  const parsedAddress = JSON.parse(address);

  if (parsedAddress.gstNumber && parsedAddress.gstNumber.trim()) {
    await User.findByIdAndUpdate(userId, {
      gst: parsedAddress.gstNumber.trim()
    });
  }
} catch (err) {
  console.error("Failed to update user GST:", err.message);
}

};


export const getMyAddresses = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const addresses = await Address.find({ userId }).sort({ isDefault: -1, createdAt: -1 });
    return sendResponse(res, 200, true, 'Addresses fetched successfully.', { addresses });
  } catch (error) {
    next(error);
  }
};

export const updateAddress = async (req, res, next) => {
  try { 
    const { type, address, isDefault } = req.body;
    const userId = req.user._id;

    const existingAddress = await Address.findOne({ _id: req.params.id, userId });
    if (!existingAddress) {
      return sendResponse(res, 404, false, 'Address not found.');
    }

    if (type) existingAddress.type = type;
    if (address) existingAddress.address = address.trim();
    if (isDefault !== undefined) {
      const defaultState = isDefault === true || isDefault === 'true';
      if (defaultState) {
        // Set all other addresses of same type to isDefault=false
        await Address.updateMany({ userId, type: existingAddress.type }, { isDefault: false });
      }
      existingAddress.isDefault = defaultState;
    }

    await existingAddress.save();
        try {
      if (address) {
        const parsedAddress = JSON.parse(address);
        const updatedGst = parsedAddress.gstNumber?.trim().toUpperCase();

        if (updatedGst) {
          // 1. Update GST in User
          await User.findByIdAndUpdate(userId, {
            gst: updatedGst
          });

          // 2. Sync this updated GST to all other addresses of this user
          const otherAddresses = await Address.find({ userId, _id: { $ne: existingAddress._id } });
          for (const addr of otherAddresses) {
            try {
              const parsed = JSON.parse(addr.address);
              parsed.gstNumber = updatedGst;
              addr.address = JSON.stringify(parsed);
              await addr.save();
            } catch (jsonErr) {
              console.error("Error parsing address JSON in updateAddress sync:", jsonErr.message);
            }
          }
        }
      }
    } catch (err) {
      console.error("Failed to update user GST and sync addresses:", err.message);
    }
    
    return sendResponse(res, 200, true, 'Address updated successfully.', { address: existingAddress });
  } catch (error) {
    next(error);
  }
};

export const deleteAddress = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const deleted = await Address.findOneAndDelete({ _id: req.params.id, userId });
    if (!deleted) {
      return sendResponse(res, 404, false, 'Address not found.');
    }
    return sendResponse(res, 200, true, 'Address deleted successfully.');
  } catch (error) {
    next(error);
  }
};


