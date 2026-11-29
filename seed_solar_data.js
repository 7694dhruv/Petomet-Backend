import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

import Admin from './models/Admin.js';
import Category from './models/Category.js';
import Subcategory from './models/Subcategory.js';
import Product from './models/Product.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '.env') });

const categoriesData = [
  {
    name: 'Solar Panels',
    slug: 'solar-panels',
    subs: [
      { name: 'Monocrystalline Panels', slug: 'monocrystalline-panels' },
      { name: 'Polycrystalline Panels', slug: 'polycrystalline-panels' },
      { name: 'Bifacial Panels', slug: 'bifacial-panels' }
    ]
  },
  {
    name: 'Solar Inverters',
    slug: 'solar-inverters',
    subs: [
      { name: 'String Inverters', slug: 'string-inverters' },
      { name: 'Microinverters', slug: 'microinverters' },
      { name: 'Hybrid Inverters', slug: 'hybrid-inverters' }
    ]
  },
  {
    name: 'Solar Batteries',
    slug: 'solar-batteries',
    subs: [
      { name: 'Lithium-Ion Batteries', slug: 'lithium-ion-batteries' },
      { name: 'Lead-Acid Batteries', slug: 'lead-acid-batteries' },
      { name: 'Flow Batteries', slug: 'flow-batteries' }
    ]
  },
  {
    name: 'Mounting Structures',
    slug: 'mounting-structures',
    subs: [
      { name: 'Roof Mounts', slug: 'roof-mounts' },
      { name: 'Ground Mounts', slug: 'ground-mounts' },
      { name: 'Carport Mounts', slug: 'carport-mounts' }
    ]
  },
  {
    name: 'Solar Accessories',
    slug: 'solar-accessories',
    subs: [
      { name: 'Solar Cables', slug: 'solar-cables' },
      { name: 'Connectors', slug: 'connectors' },
      { name: 'Charge Controllers', slug: 'charge-controllers' }
    ]
  }
];

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });
    console.log('MongoDB connected successfully');
  } catch (err) {
    console.error('Error connecting to MongoDB:', err.message);
    process.exit(1);
  }
};

const seedData = async () => {
  await connectDB();

  try {
    let admin = await Admin.findOne();
    if (!admin) {
      console.log('No Admin found, creating a dummy admin...');
      admin = await Admin.create({
        name: 'Seed Admin',
        email: 'seedadmin@solyug.com',
        password: 'Password123!',
        role: 'SUPER_ADMIN'
      });
    }

    console.log('Clearing existing solar products, categories and subcategories...');
    // Be careful, this won't delete all products, we only want to seed.
    // We can just add them.
    
    const seededCategories = {};
    const seededSubcategories = {};

    console.log('Creating Categories and Subcategories...');
    for (const catData of categoriesData) {
      let category = await Category.findOne({ slug: catData.slug });
      if (!category) {
        category = await Category.create({
          name: catData.name,
          slug: catData.slug,
          description: `High-quality ${catData.name} for your solar needs.`
        });
      }
      seededCategories[catData.slug] = category._id;

      for (const subData of catData.subs) {
        let subcategory = await Subcategory.findOne({ slug: subData.slug });
        if (!subcategory) {
          subcategory = await Subcategory.create({
            name: subData.name,
            slug: subData.slug,
            category: category._id,
            description: `Explore our range of ${subData.name}.`
          });
        }
        seededSubcategories[subData.slug] = {
          id: subcategory._id,
          catId: category._id,
          name: subData.name
        };
      }
    }

    console.log('Generating 50 Products...');
    const productsToInsert = [];
    const subkeys = Object.keys(seededSubcategories);
    
    // We want 50 products. 50 / 15 = ~3-4 products per subcategory
    let productIndex = 1;

    for (let i = 0; i < 50; i++) {
      const subKey = subkeys[i % subkeys.length];
      const subInfo = seededSubcategories[subKey];
      
      const price = Math.floor(Math.random() * (50000 - 1000 + 1)) + 1000;
      const gstPercentages = [5, 12, 18];
      const gstPercentage = gstPercentages[Math.floor(Math.random() * gstPercentages.length)];
      
      const productName = `${subInfo.name} Pro Model ${productIndex}`;
      const slug = `${subInfo.name.toLowerCase().replace(/ /g, '-')}-pro-model-${productIndex}`;
      
      productsToInsert.push({
        name: productName,
        slug: slug,
        shortDescription: `Top-tier ${subInfo.name} for commercial and residential use.`,
        fullDescription: `Detailed description for ${productName}. Built with durability and efficiency in mind.`,
        SKU: `SOL-${subKey.substring(0,3).toUpperCase()}-${productIndex.toString().padStart(4, '0')}`,
        category: subInfo.catId,
        subcategory: subInfo.id,
        price: price,
        discountPercentage: Math.floor(Math.random() * 15),
        gstPercentage: gstPercentage,
        stock: Math.floor(Math.random() * 200) + 10,
        createdBy: admin._id,
        updatedBy: admin._id,
        status: 'Active',
        shippingWeight: '10 kg',
        itemDimensions: 'Various',
        materialsUsed: 'High-grade Silicon/Aluminum/Copper',
        warranty: '5 Years',
        delivery: 'Safe and Insured',
        returns: '7 Days Return',
        checkout: '100% Secure'
      });

      productIndex++;
    }

    for (const prodData of productsToInsert) {
      let product = await Product.findOne({ slug: prodData.slug });
      if (!product) {
        await Product.create(prodData);
      }
    }

    console.log('Successfully seeded 15 categories/subcategories and 50 products!');
    process.exit(0);

  } catch (err) {
    console.error('Error seeding data:', err);
    process.exit(1);
  }
};

seedData();
