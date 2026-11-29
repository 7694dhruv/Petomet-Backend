import mongoose from 'mongoose';
import dotenv from 'dotenv';
import PromoText from './models/PromoText.js';

dotenv.config();

async function run() {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/solyug-admin';
  console.log(`Connecting to MongoDB at: ${uri}`);
  await mongoose.connect(uri);

  // Clear existing
  await PromoText.deleteMany({});
  console.log('Cleared existing promo texts.');

  // Create default promo text
  const defaultPromo = await PromoText.create({
    text: 'Summer Deals: Save 20% on MPPT Panels!',
    link: '/shop',
    status: 'Active',
    displayOrder: 0
  });

  console.log('Seeded default promo text:', defaultPromo);

  await mongoose.disconnect();
}

run().catch(console.error);
