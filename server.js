import express from 'express';
import dotenv from 'dotenv';
import cors from 'cors';
import connectDB from './config/db.js';
import { errorHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/authRoutes.js';
import profileRoutes from './routes/profileRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import blogRoutes from './routes/blogRoutes.js';
import productRoutes from './routes/productRoutes.js';
import categoryRoutes from './routes/categoryRoutes.js';
import subcategoryRoutes from './routes/subcategoryRoutes.js';
import userRoutes from './routes/userRoutes.js';
import userActivityRoutes from './routes/userActivityRoutes.js';
import inventoryRoutes from './routes/inventoryRoutes.js';
import wishlistRoutes from './routes/wishlistRoutes.js';
import cartRoutes from './routes/cartRoutes.js';
import brandRoutes from './routes/brandRoutes.js';
import bannerRoutes from './routes/bannerRoutes.js';
import reviewRoutes from './routes/reviewRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import addressRoutes from './routes/addressRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import bulkOrderRoutes from './routes/bulkOrderRoutes.js';
import popupRoutes from './routes/popupRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import promoTextRoutes from './routes/promoTextRoutes.js';
import campaignRoutes from './routes/campaignRoutes.js';
import settingRoutes from './routes/SettingRoutes.js';
import shippingRoutes from './routes/shippingRoutes.js';
import couponRoutes from './routes/couponRoutes.js';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);


// Load env vars
dotenv.config();

// Connect Database
connectDB();

const app = express();

// Middlewares
app.use(cors({
  origin: true,
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routing Mappings
app.use('/api/admin/auth', authRoutes);
app.use('/api/admin/profile', profileRoutes);
app.use('/api/admins', adminRoutes);
app.use('/api/blogs', blogRoutes);
app.use('/api/products', productRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/subcategories', subcategoryRoutes);
app.use('/api/users', userRoutes);
app.use('/api/auth', userRoutes);
app.use('/api/user-activity', userActivityRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/wishlist', wishlistRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/brands', brandRoutes);
app.use('/api/banners', bannerRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/addresses', addressRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/bulk-orders', bulkOrderRoutes);
app.use('/api/popups', popupRoutes);
app.use('/api/admin/dashboard', dashboardRoutes);
app.use('/api/promos', promoTextRoutes);
app.use('/api/campaigns', campaignRoutes);
app.use('/api/shipping', shippingRoutes);
app.use('/api/settings', settingRoutes);
 app.use('/api/coupons', couponRoutes);


// Static uploads mapping
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));


// Test/Health check endpoint
app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'OK', message: 'Solyug Energy Admin Panel Backend is healthy.' });
});

// Centralized error handler
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running in ${process.env.NODE_ENV} mode on port ${PORT}`);
});
