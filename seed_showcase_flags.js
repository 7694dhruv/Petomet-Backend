import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import Product from './models/Product.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '.env') });

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('MongoDB connected successfully');
  } catch (err) {
    console.error('Error connecting to MongoDB:', err.message);
    process.exit(1);
  }
};

const run = async () => {
  await connectDB();

  try {
    console.log('Resetting showcase flags on all products...');
    await Product.updateMany({}, { $set: { isBestSeller: false, isTrending: false } });

    const activeProducts = await Product.find({ isDeleted: false, status: 'Active' });
    console.log(`Found ${activeProducts.length} active products in database.`);

    if (activeProducts.length === 0) {
      console.log('No active products found to flag. Please run product seeding first.');
      process.exit(0);
    }

    // Assign 8 Best Sellers
    const bestSellerCount = Math.min(8, activeProducts.length);
    for (let i = 0; i < bestSellerCount; i++) {
      activeProducts[i].isBestSeller = true;
      await activeProducts[i].save();
      console.log(`Flagged as Best Seller: ${activeProducts[i].name}`);
    }

    // Assign 8 Trending Products (using different ones if possible)
    const trendingStartIndex = bestSellerCount % activeProducts.length;
    const trendingCount = Math.min(8, activeProducts.length);
    for (let i = 0; i < trendingCount; i++) {
      const idx = (trendingStartIndex + i) % activeProducts.length;
      activeProducts[idx].isTrending = true;
      await activeProducts[idx].save();
      console.log(`Flagged as Trending: ${activeProducts[idx].name}`);
    }

    console.log('Showcase flags seeded successfully!');
    process.exit(0);
  } catch (err) {
    console.error('Error seeding showcase flags:', err);
    process.exit(1);
  }
};

run();
