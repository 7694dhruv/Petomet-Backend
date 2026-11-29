import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Brand from './models/Brand.js';
import Product from './models/Product.js';

dotenv.config();

const BRANDS = [
  'Lenovo',
  'Sony',
  'Apple',
  'Philips',
  'Panasonic',
  'DeWalt',
  'Fluke',
  'Seiko',
  'Solyug Energy'
];

async function run() {
  console.log(`Connecting to MongoDB at: ${process.env.MONGO_URI}`);
  await mongoose.connect(process.env.MONGO_URI);

  console.log('Syncing brands...');
  const brandDocMap = {};

  for (const bName of BRANDS) {
    const slug = bName.toLowerCase().replace(/ /g, '-').replace(/[^\w\-]+/g, '');
    let brand = await Brand.findOne({ slug });
    if (!brand) {
      brand = await Brand.create({
        name: bName,
        slug,
        status: 'Active'
      });
      console.log(`Created Brand: ${bName}`);
    } else {
      console.log(`Brand exists: ${bName}`);
    }
    brandDocMap[bName] = brand;
  }

  console.log('Mapping products to brands...');
  const products = await Product.find({ isDeleted: false });
  let updatedCount = 0;

  for (const p of products) {
    let matchedBrandName = 'Solyug Energy'; // fallback default

    if (p.name.includes('Lenovo')) matchedBrandName = 'Lenovo';
    else if (p.name.includes('Sony')) matchedBrandName = 'Sony';
    else if (p.name.includes('Apple') || p.name.includes('iPhone')) matchedBrandName = 'Apple';
    else if (p.name.includes('Philips')) matchedBrandName = 'Philips';
    else if (p.name.includes('Panasonic')) matchedBrandName = 'Panasonic';
    else if (p.name.includes('DeWalt')) matchedBrandName = 'DeWalt';
    else if (p.name.includes('Fluke')) matchedBrandName = 'Fluke';
    else if (p.name.includes('Seiko')) matchedBrandName = 'Seiko';

    const brandDoc = brandDocMap[matchedBrandName];
    if (brandDoc) {
      p.brand = brandDoc._id;
      await p.save();
      updatedCount++;
      console.log(`Linked Product: "${p.name}" -> Brand: "${matchedBrandName}"`);
    }
  }

  console.log(`Brand seeding complete. Created/Verified ${BRANDS.length} brands. Linked ${updatedCount} products.`);
  await mongoose.disconnect();
}

run().catch(console.error);
