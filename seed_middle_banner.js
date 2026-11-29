import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Banner from './models/Banner.js';

dotenv.config();

async function run() {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/solyug-admin';
  console.log(`Connecting to MongoDB at: ${uri}`);
  await mongoose.connect(uri);

  // Clear any existing Home Middle Banners
  await Banner.deleteMany({ location: 'Home Middle Banner' });
  console.log('Cleared existing Home Middle Banners.');

  // Create Home Middle Banner
  const banner = await Banner.create({
    title: 'Supercharge Your Solar Power',
    subtitle: 'Exclusive Wholesale Deals',
    description: 'Get up to 25% discount on solar monocrystalline panels and pro-grade hybrid inverters today. Limited-time wholesale offer.',
    buttonText: 'Explore Collection',
    buttonUrl: '/shop',
    desktopImage: 'https://images.unsplash.com/photo-1509391366360-2e959784a276?w=1200&q=80',
    tabletImage: 'https://images.unsplash.com/photo-1509391366360-2e959784a276?w=800&q=80',
    mobileImage: 'https://images.unsplash.com/photo-1509391366360-2e959784a276?w=400&q=80',
    location: 'Home Middle Banner',
    displayOrder: 1,
    status: 'Active',
    startDate: new Date('2026-01-01'),
    endDate: new Date('2028-12-31')
  });

  console.log('Seeded Home Middle Banner successfully:', banner);

  await mongoose.disconnect();
}

run().catch(console.error);
