import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const categorySchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  slug: { type: String, required: true, unique: true },
  description: { type: String, default: '' },
  status: { type: String, default: 'Active' },
  isDeleted: { type: Boolean, default: false }
}, { collection: 'categories' });

const subcategorySchema = new mongoose.Schema({
  name: { type: String, required: true },
  slug: { type: String, required: true },
  category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
  status: { type: String, default: 'Active' },
  isDeleted: { type: Boolean, default: false }
}, { collection: 'subcategories' });

const productSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  slug: { type: String, required: true, unique: true },
  SKU: { type: String, required: true, unique: true },
  price: { type: Number, required: true },
  discountPercentage: { type: Number, default: 0 },
  gstPercentage: { type: Number, required: true },
  sellingPrice: { type: Number, default: 0 },
  stock: { type: Number, default: 10 },
  featuredImage: { type: String, default: '' },
  gallery: { type: [String], default: [] },
  status: { type: String, default: 'Active' },
  category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
  subcategory: { type: mongoose.Schema.Types.ObjectId, ref: 'Subcategory', required: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId },
  updatedBy: { type: mongoose.Schema.Types.ObjectId },
  isDeleted: { type: Boolean, default: false }
}, { collection: 'products' });

const Category = mongoose.models.Category || mongoose.model('Category', categorySchema);
const Subcategory = mongoose.models.Subcategory || mongoose.model('Subcategory', subcategorySchema);
const Product = mongoose.models.Product || mongoose.model('Product', productSchema);

// const CATEGORIES_DATA = [
//   {
//     id: 'electronics',
//     name: 'Electronics & Gadgets',
//     description: 'Computers, smartphones, and accessories',
//     subcategories: [
//       { name: 'Computers & Laptops' },
//       { name: 'Smartphones & Tablets' },
//       { name: 'Audio & Entertainment' },
//       { name: 'Smart Wearables' }
//     ]
//   },
//   {
//     id: 'energy',
//     name: 'Solar & Energy Solutions',
//     description: 'Eco-friendly solar panels and accessories',
//     subcategories: [
//       { name: 'Solar Panels' },
//       { name: 'Power Inverters' },
//       { name: 'Energy Storage' },
//       { name: 'Charge Controllers' }
//     ]
//   },
//   {
//     id: 'appliances',
//     name: 'Home Appliances',
//     description: 'Modern devices for smart homes',
//     subcategories: [
//       { name: 'Kitchen Appliances' },
//       { name: 'Heating & Cooling' },
//       { name: 'Laundry & Cleaning' }
//     ]
//   },
//   {
//     id: 'industrial',
//     name: 'Industrial & Power Tools',
//     description: 'Hardware, tools, and testing kits',
//     subcategories: [
//       { name: 'Power Tools' },
//       { name: 'Testing & Instruments' },
//       { name: 'Safety & Equipment' }
//     ]
//   },
//   {
//     id: 'fashion',
//     name: 'Fashion & Wear',
//     description: 'Curated apparel and lifestyle products',
//     subcategories: [
//       { name: 'Men\'s Wear' },
//       { name: 'Women\'s Wear' },
//       { name: 'Accessories' }
//     ]
//   }
// ];

// const PRODUCTS_DATA = [
//   {
//     name: 'Solyug Monocrystalline Solar Panel 400W',
//     sku: 'SOL-MONO-400W',
//     category: 'energy',
//     subcategory: 'Solar Panels',
//     price: 15999,
//     discountPercentage: 10,
//     gstPercentage: 18,
//     image: 'https://images.unsplash.com/photo-1509391366360-2e959784a276?w=600&q=80',
//     description: 'High-efficiency monocrystalline PV panel for home and commercial solar setups.',
//     stock: 25,
//     rating: 4.8
//   },
//   {
//     name: 'Solyug Smart Hybrid Inverter 10kW',
//     sku: 'INV-HYB-10KW',
//     category: 'energy',
//     subcategory: 'Power Inverters',
//     price: 68500,
//     discountPercentage: 15,
//     gstPercentage: 18,
//     image: 'https://images.unsplash.com/photo-1558441719-ff34b0524a24?w=600&q=80',
//     description: '10kW dual MPPT hybrid solar inverter with smart grid-tied operations.',
//     stock: 6,
//     rating: 4.7
//   },
//   {
//     name: 'Lithium LiFePO4 Battery Pack 200Ah 48V',
//     sku: 'BAT-LIFE-200A',
//     category: 'energy',
//     subcategory: 'Energy Storage',
//     price: 82000,
//     discountPercentage: 5,
//     gstPercentage: 18,
//     image: 'https://images.unsplash.com/photo-1620714223084-8fcacc6dfd8d?w=600&q=80',
//     description: 'Deep cycle lithium iron phosphate battery with smart BMS and 5000+ lifecycle.',
//     stock: 12,
//     rating: 4.9
//   },
//   {
//     name: 'Lenovo ThinkPad X1 Carbon Gen 11',
//     sku: 'LAP-THINK-X1',
//     category: 'electronics',
//     subcategory: 'Computers & Laptops',
//     price: 145000,
//     discountPercentage: 8,
//     gstPercentage: 18,
//     image: 'https://images.unsplash.com/photo-1588872657578-7efd1f1555ed?w=600&q=80',
//     description: 'Intel Core i7, 32GB RAM, 1TB SSD, 14" OLED Display, Ultra-light Business Laptop.',
//     stock: 15,
//     rating: 4.6
//   },
//   {
//     name: 'Apple iPhone 15 Pro Max 256GB',
//     sku: 'PHN-IP15-PRO',
//     category: 'electronics',
//     subcategory: 'Smartphones & Tablets',
//     price: 129000,
//     discountPercentage: 5,
//     gstPercentage: 18,
//     image: 'https://images.unsplash.com/photo-1695048133142-1a20484d2569?w=600&q=80',
//     description: 'Titanium design, A17 Pro chip, 5x Telephoto camera, action button.',
//     stock: 20,
//     rating: 4.8
//   },
//   {
//     name: 'Sony WH-1000XM5 Wireless Headphones',
//     sku: 'AUD-SONY-XM5',
//     category: 'electronics',
//     subcategory: 'Audio & Entertainment',
//     price: 29999,
//     discountPercentage: 12,
//     gstPercentage: 18,
//     image: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600&q=80',
//     description: 'Industry-leading noise cancellation, 30 hours battery, crystal clear hands-free calls.',
//     stock: 0,
//     rating: 4.7
//   },
//   {
//     name: 'Philips Air Fryer XXL 6.2L',
//     sku: 'KIT-AIRFRY-6L',
//     category: 'appliances',
//     subcategory: 'Kitchen Appliances',
//     price: 12499,
//     discountPercentage: 10,
//     gstPercentage: 18,
//     image: 'https://images.unsplash.com/photo-1621972750749-0fbb1abb7736?w=600&q=80',
//     description: 'Fry with up to 90% less fat. Rapid Air technology, digital touch panel.',
//     stock: 8,
//     rating: 4.5
//   },
//   {
//     name: 'Panasonic 1.5 Ton 5 Star Smart AC',
//     sku: 'AC-PANAS-15T',
//     category: 'appliances',
//     subcategory: 'Heating & Cooling',
//     price: 42500,
//     discountPercentage: 10,
//     gstPercentage: 18,
//     image: 'https://images.unsplash.com/photo-1621905252507-b354bc25edac?w=600&q=80',
//     description: 'Twin-cool inverter AC, MirAie App connectivity, PM 2.5 filter.',
//     stock: 4,
//     rating: 4.4
//   },
//   {
//     name: 'DeWalt Cordless Drill Kit 20V Max',
//     sku: 'TOOL-DEW-DRL',
//     category: 'industrial',
//     subcategory: 'Power Tools',
//     price: 8499,
//     discountPercentage: 10,
//     gstPercentage: 18,
//     image: 'https://images.unsplash.com/photo-1504148455328-c376907d081c?w=600&q=80',
//     description: 'Compact lightweight design fits into tight areas. 2-speed transmission.',
//     stock: 14,
//     rating: 4.8
//   },
//   {
//     name: 'Fluke 87V Industrial Multimeter',
//     sku: 'TST-FLUKE-MM',
//     category: 'industrial',
//     subcategory: 'Testing & Instruments',
//     price: 34500,
//     discountPercentage: 5,
//     gstPercentage: 18,
//     image: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=600&q=80',
//     description: 'True-RMS accuracy with manual and auto-ranging. Built for harsh industrial environments.',
//     stock: 9,
//     rating: 4.9
//   },
//   {
//     name: 'Seiko 5 Sports Automatic Watch',
//     sku: 'WAT-SEIKO-5',
//     category: 'fashion',
//     subcategory: 'Accessories',
//     price: 26000,
//     discountPercentage: 15,
//     gstPercentage: 18,
//     image: 'https://images.unsplash.com/photo-1524592094714-0f0654e20314?w=600&q=80',
//     description: 'Automatic caliber 4R36 movement, day/date display, stainless steel bracelet.',
//     stock: 11,
//     rating: 4.6
//   }
// ];

async function run() {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/solyug-admin';
  console.log(`Connecting to MongoDB at: ${uri}`);
  await mongoose.connect(uri);

  // Get dummy admin ID if exists
  const AdminModel = mongoose.model('Admin', new mongoose.Schema({}, { strict: false }));
  const admin = await AdminModel.findOne();
  const adminId = admin ? admin._id : new mongoose.Types.ObjectId();

  console.log('Syncing categories and subcategories...');
  for (const cat of CATEGORIES_DATA) {
    const slug = cat.id;
    let category = await Category.findOne({ slug });
    if (!category) {
      category = await Category.create({
        name: cat.name,
        slug,
        description: cat.description
      });
      console.log(`Created Category: ${category.name}`);
    } else {
      console.log(`Category exists: ${category.name}`);
    }
    
    for (const sub of cat.subcategories) {
      const subSlug = sub.name.toLowerCase().replace(/ & /g, '-').replace(/ /g, '-');
      let subcategory = await Subcategory.findOne({ name: sub.name });
      if (!subcategory) {
        try {
          subcategory = await Subcategory.create({
            name: sub.name,
            slug: subSlug,
            category: category._id
          });
          console.log(`  Created Subcategory: ${subcategory.name}`);
        } catch (err) {
          console.error(`  Failed to create subcategory ${sub.name}: ${err.message}`);
        }
      }
    }
  }

  // Re-fetch category and subcategory map to seed products correctly
  const categories = await Category.find();
  const subcategories = await Subcategory.find();

  console.log('Syncing products...');
  for (const prod of PRODUCTS_DATA) {
    const dbCat = categories.find(c => c.slug === prod.category);
    if (!dbCat) {
      console.error(`Category ${prod.category} not found, skipping product ${prod.name}`);
      continue;
    }
    
    const dbSub = subcategories.find(s => s.name === prod.subcategory);
    if (!dbSub) {
      console.error(`Subcategory ${prod.subcategory} not found, skipping product ${prod.name}`);
      continue;
    }

    const cleanSKU = prod.sku.trim().toUpperCase();
    let product = await Product.findOne({ SKU: cleanSKU });

    if (!product) {
      const slug = prod.name.toLowerCase().replace(/ & /g, '-').replace(/ /g, '-').replace(/[^\w\-]+/g, '');
      
      // Calculate selling price
      const discount = prod.discountPercentage || 0;
      const discountedPrice = prod.price - (prod.price * discount / 100);
      const sellingPrice = Math.round((discountedPrice * (1 + prod.gstPercentage / 100)) * 100) / 100;
      
      try {
        product = await Product.create({
          name: prod.name,
          slug,
          SKU: cleanSKU,
          price: prod.price,
          discountPercentage: prod.discountPercentage,
          gstPercentage: prod.gstPercentage,
          sellingPrice,
          stock: prod.stock,
          featuredImage: prod.image,
          category: dbCat._id,
          subcategory: dbSub._id,
          createdBy: adminId,
          updatedBy: adminId
        });
        console.log(`Created Product: ${prod.name} (SKU: ${prod.sku}, Price: ₹${sellingPrice})`);
      } catch (err) {
        console.error(`Failed to create product ${prod.name}: ${err.message}`);
      }
    } else {
      console.log(`Product exists: ${product.name} (${product.SKU})`);
    }
  }
  
  const finalCat = await Category.countDocuments();
  const finalSub = await Subcategory.countDocuments();
  const finalProd = await Product.countDocuments();
  console.log(`Database sync complete. Categories: ${finalCat}, Subcategories: ${finalSub}, Products: ${finalProd}`);
  await mongoose.disconnect();
}

run().catch(console.error);
