import { Jimp } from 'jimp';
import path from 'path';
import fs from 'fs';

export const generateResponsiveImages = async (req, res, next) => {
  try {
    // If no files were uploaded, continue
    if (!req.files) {
      return next();
    }

    const uploadDir = 'uploads/';

    // Ensure upload directory exists
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    // Handle desktop image if uploaded
    if (req.files.desktopImage && req.files.desktopImage.length > 0) {
      const desktopFile = req.files.desktopImage[0];
      const ext = path.extname(desktopFile.filename);
      const baseName = path.basename(desktopFile.filename, ext);

      req.body.desktopImage = `/uploads/${desktopFile.filename}`;

      const needsTablet = !req.files.tabletImage || req.files.tabletImage.length === 0;
      const needsMobile = !req.files.mobileImage || req.files.mobileImage.length === 0;

      if (needsTablet || needsMobile) {
        const image = await Jimp.read(desktopFile.path);

        // Auto-generate tablet image if not uploaded
        if (needsTablet) {
          const tabletFilename = `${baseName}-tablet${ext}`;
          const tabletPath = path.join(uploadDir, tabletFilename);
          
          const tabletImage = image.clone();
          if (tabletImage.width > 1024) {
            tabletImage.resize({ w: 1024 });
          }
          await tabletImage.write(tabletPath);

          req.body.tabletImage = `/uploads/${tabletFilename}`;
        }

        // Auto-generate mobile image if not uploaded
        if (needsMobile) {
          const mobileFilename = `${baseName}-mobile${ext}`;
          const mobilePath = path.join(uploadDir, mobileFilename);
          
          const mobileImage = image.clone();
          if (mobileImage.width > 640) {
            mobileImage.resize({ w: 640 });
          }
          await mobileImage.write(mobilePath);

          req.body.mobileImage = `/uploads/${mobileFilename}`;
        }
      }
    }

    // Handle tablet image if uploaded explicitly
    if (req.files.tabletImage && req.files.tabletImage.length > 0) {
      req.body.tabletImage = `/uploads/${req.files.tabletImage[0].filename}`;
    }

    // Handle mobile image if uploaded explicitly
    if (req.files.mobileImage && req.files.mobileImage.length > 0) {
      req.body.mobileImage = `/uploads/${req.files.mobileImage[0].filename}`;
    }

    next();
  } catch (error) {
    console.error('Error generating responsive images:', error);
    next(error);
  }
};
