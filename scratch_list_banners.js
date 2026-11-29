import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Banner from './models/Banner.js';

dotenv.config();

async function run() {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/solyug-admin';
  console.log(`Connecting to MongoDB at: ${uri}`);
  await mongoose.connect(uri);

  const banners = await Banner.find({});
  console.log(`Found ${banners.length} banners:`);
  console.log(JSON.stringify(banners, null, 2));

  await mongoose.disconnect();
}

run().catch(console.error);
