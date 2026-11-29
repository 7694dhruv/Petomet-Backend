import mongoose from 'mongoose';

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI);
    console.log(`MongoDB Connected: ${conn.connection.host}`);
    try {
      await conn.connection.db.collection('carts').dropIndex('userId_1_productId_1');
      console.log('Successfully dropped old cart unique index');
    } catch (indexErr) {
      // Ignore error if index doesn't exist
    }
    try {
      await conn.connection.db.collection('users').dropIndex('gst_1');
      // console.log('Successfully dropped old gst unique index');
    } catch (indexErr) {
      // Ignore error if index doesn't exist
    }
  } catch (error) {
    console.error(`Database connection error: ${error.message}`);
    process.exit(1);
  }
};

export default connectDB;
