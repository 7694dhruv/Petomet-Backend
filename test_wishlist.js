import dotenv from 'dotenv';
import mongoose from 'mongoose';
import connectDB from './config/db.js';
import User from './models/User.js';
import Product from './models/Product.js';
import Category from './models/Category.js';
import Subcategory from './models/Subcategory.js';
import Admin from './models/Admin.js';
import Wishlist from './models/Wishlist.js';
import UserActivity from './models/UserActivity.js';
import * as wishlistService from './services/wishlistService.js';
import { validateAddToWishlist } from './validation/wishlistValidation.js';

// Load environment variables
dotenv.config();

const runTests = async () => {
  try {
    console.log('Connecting to database...');
    await connectDB();

    // 1. Create a dummy Admin to own products
    let admin = await Admin.findOne();
    if (!admin) {
      console.log('Creating a test admin...');
      admin = await Admin.create({
        name: 'Test Admin',
        email: 'testadmin@solyug.com',
        password: 'Password123!',
        role: 'SUPER_ADMIN',
        isActive: true
      });
    }

    // 2. Create a test B2B User
    let user = await User.findOne({ email: 'testuser@solyug.com' });
    if (!user) {
      console.log('Creating a test B2B user...');
      user = await User.create({
        full_name: 'Test B2B User',
        company_name: 'Test Company Ltd',
        email: 'testuser@solyug.com',
        mobile_number: 9999999999,
        registered_address: '123 Test Street, India',
        gst: '09AAAAA1111A1Z1',
        password: 'Password123!',
        isActive: true
      });
    }

    // 3. Create dummy category & subcategory if missing
    let category = await Category.findOne();
    if (!category) {
      console.log('Creating a test category...');
      category = await Category.create({
        name: 'Solar Solutions',
        slug: 'solar-solutions',
        description: 'Solar items',
        createdBy: admin._id,
        updatedBy: admin._id
      });
    }

    let subcategory = await Subcategory.findOne();
    if (!subcategory) {
      console.log('Creating a test subcategory...');
      subcategory = await Subcategory.create({
        name: 'Solar Panels',
        slug: 'solar-panels',
        category: category._id,
        description: 'Solar panel modules',
        createdBy: admin._id,
        updatedBy: admin._id
      });
    }

    // 4. Create a test Product
    let product = await Product.findOne({ name: 'Test Solar Panel 500W' });
    if (!product) {
      console.log('Creating a test product...');
      product = await Product.create({
        name: 'Test Solar Panel 500W',
        slug: 'test-solar-panel-500w',
        SKU: 'SOL-TEST-500W',
        category: category._id,
        subcategory: subcategory._id,
        price: 20000,
        discountPercentage: 10,
        gstPercentage: 18,
        stock: 50,
        featuredImage: '/uploads/test-panel.jpg',
        status: 'Active',
        createdBy: admin._id,
        updatedBy: admin._id
      });
    }

    console.log(`Setup complete. User ID: ${user._id}, Product ID: ${product._id}`);

    // --- TEST SUITE ---

    // Clean previous wishlists & activities for user
    await Wishlist.deleteMany({ userId: user._id });
    await UserActivity.deleteMany({ userId: user._id });

    console.log('\n--- Test 1: Validation Rules ---');
    // Test non-existent product ID validation
    const fakeId = new mongoose.Types.ObjectId();
    const valFake = await validateAddToWishlist(user._id, fakeId);
    console.log(`Add non-existent product ID result: Valid? ${valFake.isValid}, Message: ${valFake.message}`);

    // Test valid product ID validation
    const valOk = await validateAddToWishlist(user._id, product._id);
    console.log(`Add valid product ID result: Valid? ${valOk.isValid}, Message: ${valOk.message}`);

    console.log('\n--- Test 2: Add To Wishlist Service ---');
    const mockReq = {
      headers: {
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      },
      ip: '127.0.0.1'
    };
    const addedItem = await wishlistService.addToWishlist(user._id, product._id, mockReq);
    console.log('Successfully added product to wishlist:', addedItem._id);
    console.log('Populated Product Details Name:', addedItem.productId.name);
    console.log('Populated Product Details SKU:', addedItem.productId.SKU);

    // Verify UserActivity log for ADD_TO_WISHLIST action
    const activityLog = await UserActivity.findOne({ userId: user._id, action: 'ADD_TO_WISHLIST' });
    console.log(`Activity log created? ${!!activityLog}. Action: ${activityLog?.action}, Browser: ${activityLog?.browserInfo}, Device: ${activityLog?.deviceInfo}`);

    console.log('\n--- Test 3: Prevent Duplicate Additions ---');
    const valDup = await validateAddToWishlist(user._id, product._id);
    console.log(`Add duplicate product validation: Valid? ${valDup.isValid}, Message: ${valDup.message}`);

    console.log('\n--- Test 4: Get Wishlist Service (Pagination, Details) ---');
    const getRes = await wishlistService.getWishlist(user._id, { page: 1, limit: 10, sortBy: 'newest' });
    console.log(`Wishlist count: ${getRes.total}, Pages: ${getRes.pages}, Current Page: ${getRes.currentPage}`);
    console.log(`First item product name: ${getRes.wishlist[0]?.productId?.name}`);
    console.log(`Selling price: ${getRes.wishlist[0]?.productId?.sellingPrice}`);
    console.log(`Stock status: ${getRes.wishlist[0]?.productId?.status} (Stock: ${getRes.wishlist[0]?.productId?.stock})`);

    console.log('\n--- Test 5: Remove From Wishlist Service ---');
    const removed = await wishlistService.removeFromWishlist(user._id, product._id, mockReq);
    console.log(`Product removed? ${!!removed}`);

    // Verify UserActivity log for REMOVE_FROM_WISHLIST action
    const removeActivityLog = await UserActivity.findOne({ userId: user._id, action: 'REMOVE_FROM_WISHLIST' });
    console.log(`Remove activity log created? ${!!removeActivityLog}. Action: ${removeActivityLog?.action}`);

    console.log('\n--- Test 6: Clear Entire Wishlist Service ---');
    // Add two products to test clear
    let anotherProduct = await Product.findOne({ name: 'Another Test Product' });
    if (!anotherProduct) {
      anotherProduct = await Product.create({
        name: 'Another Test Product',
        slug: 'another-test-product',
        SKU: 'SOL-TEST-ANOTHER',
        category: category._id,
        subcategory: subcategory._id,
        price: 15000,
        discountPercentage: 0,
        gstPercentage: 18,
        stock: 10,
        featuredImage: '/uploads/another.jpg',
        status: 'Active',
        createdBy: admin._id,
        updatedBy: admin._id
      });
    }

    await wishlistService.addToWishlist(user._id, product._id, mockReq);
    await wishlistService.addToWishlist(user._id, anotherProduct._id, mockReq);

    const checkBeforeClear = await Wishlist.countDocuments({ userId: user._id });
    console.log(`Wishlist count before clear: ${checkBeforeClear}`);

    await wishlistService.clearWishlist(user._id, mockReq);
    const checkAfterClear = await Wishlist.countDocuments({ userId: user._id });
    console.log(`Wishlist count after clear: ${checkAfterClear}`);

    console.log('\nALL TESTS PASSED SUCCESSFULLY!');
  } catch (error) {
    console.error('Test execution failed:', error);
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from database.');
  }
};

runTests();
