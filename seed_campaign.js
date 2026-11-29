import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Product from './models/Product.js';
import Campaign from './models/Campaign.js';

dotenv.config();

async function run() {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/solyug-admin';
  console.log(`Connecting to MongoDB at: ${uri}`);
  await mongoose.connect(uri);

  // Clear existing campaigns
  await Campaign.deleteMany({});
  console.log('Cleared existing campaigns.');

  // Find a product
  const product = await Product.findOne({ isDeleted: false });
  if (!product) {
    console.log('No products found to link campaign. Please add products first.');
    await mongoose.disconnect();
    return;
  }

  console.log(`Found product to link: ${product.name} (ID: ${product._id}, SKU: ${product.sku}, Price: ${product.price})`);

  // Create Campaign
  const endDate = new Date();
  endDate.setDate(endDate.getDate() + 7); // 7 days from now

  const campaign = await Campaign.create({
    title: 'Deals of the week!',
    product: product._id,
    originalPrice: product.price * 1.5, // 50% markup
    dealPrice: product.price,
    discountPercentage: 33,
    endDate: endDate,
    totalStock: 100,
    availableStock: 74,
    status: 'Active'
  });

  console.log('Seeded default deals campaign:', campaign);

  await mongoose.disconnect();
}

run().catch(console.error);
