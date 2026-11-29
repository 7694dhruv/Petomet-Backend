import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Banner from './models/Banner.js';

dotenv.config();

const BANNERS_DATA = [
  // 1. Home Hero Slider
  {
    title: "Premium Monocrystalline Solar Panels",
    subtitle: "Next-Gen Photovoltaic Efficiency",
    description: "Maximize energy yield with 22%+ module efficiency and robust weather endurance. Guaranteed long-term solar output for homes and businesses.",
    buttonText: "Explore Panels",
    buttonUrl: "/shop",
    desktopImage: "https://images.unsplash.com/photo-1509391366360-2e959784a276?w=1600&q=80",
    tabletImage: "https://images.unsplash.com/photo-1509391366360-2e959784a276?w=1024&q=80",
    mobileImage: "https://images.unsplash.com/photo-1509391366360-2e959784a276?w=640&q=80",
    location: "Home Hero Slider",
    displayOrder: 1,
    status: "Active",
    openInNewTab: false,
    startDate: new Date(Date.now() - 24 * 60 * 60 * 1000), // yesterday
    endDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // 1 year from now
    createdBy: "System",
    lastUpdatedBy: "System"
  },
  {
    title: "Smart Hybrid Inverters & Chargers",
    subtitle: "Seamless Energy Toggles & Sync",
    description: "Seamless power toggles, grid-tie synchronization, and complete pure sine wave flow. Built to endure heavy industrial and residential loads.",
    buttonText: "View Inverters",
    buttonUrl: "/shop",
    desktopImage: "https://images.unsplash.com/photo-1558441719-ff34b0524a24?w=1600&q=80",
    tabletImage: "https://images.unsplash.com/photo-1558441719-ff34b0524a24?w=1024&q=80",
    mobileImage: "https://images.unsplash.com/photo-1558441719-ff34b0524a24?w=640&q=80",
    location: "Home Hero Slider",
    displayOrder: 2,
    status: "Active",
    openInNewTab: false,
    startDate: new Date(Date.now() - 24 * 60 * 60 * 1000), // yesterday
    endDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // 1 year from now
    createdBy: "System",
    lastUpdatedBy: "System"
  },
  {
    title: "Complete Hybrid Solar Energy Kits",
    subtitle: "Residential & Commercial Backup",
    description: "Customized residential and commercial backup kits with smart lithium LiFePO4 batteries. Complete independent off-grid and hybrid setups.",
    buttonText: "Request Quote",
    buttonUrl: "/contact",
    desktopImage: "https://images.unsplash.com/photo-1620714223084-8fcacc6dfd8d?w=1600&q=80",
    tabletImage: "https://images.unsplash.com/photo-1620714223084-8fcacc6dfd8d?w=1024&q=80",
    mobileImage: "https://images.unsplash.com/photo-1620714223084-8fcacc6dfd8d?w=640&q=80",
    location: "Home Hero Slider",
    displayOrder: 3,
    status: "Active",
    openInNewTab: false,
    startDate: new Date(Date.now() - 24 * 60 * 60 * 1000), // yesterday
    endDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // 1 year from now
    createdBy: "System",
    lastUpdatedBy: "System"
  },
  // 2. Home Promotional Banner
  {
    title: "Solar Battery Backup Kits",
    subtitle: "20% OFF THIS WEEK",
    description: "Get reliable, uninterrupted backup power for your home with our smart lithium LiFePO4 solar battery kits. Advanced BMS included.",
    buttonText: "Shop Battery Kits",
    buttonUrl: "/shop",
    desktopImage: "https://images.unsplash.com/photo-1620714223084-8fcacc6dfd8d?w=800&q=80",
    tabletImage: "https://images.unsplash.com/photo-1620714223084-8fcacc6dfd8d?w=600&q=80",
    mobileImage: "https://images.unsplash.com/photo-1620714223084-8fcacc6dfd8d?w=400&q=80",
    location: "Home Promotional Banner",
    displayOrder: 1,
    status: "Active",
    openInNewTab: false,
    startDate: new Date(Date.now() - 24 * 60 * 60 * 1000), // yesterday
    endDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // 1 year from now
    createdBy: "System",
    lastUpdatedBy: "System"
  },
  {
    title: "Commercial Solar Power Panels",
    subtitle: "INVEST IN FUTURE",
    description: "Reduce operational energy costs of your facility. Zero-down commercial lease plans available with customized design estimates.",
    buttonText: "Lease Estimate",
    buttonUrl: "/contact",
    desktopImage: "https://images.unsplash.com/photo-1509391366360-2e959784a276?w=800&q=80",
    tabletImage: "https://images.unsplash.com/photo-1509391366360-2e959784a276?w=600&q=80",
    mobileImage: "https://images.unsplash.com/photo-1509391366360-2e959784a276?w=400&q=80",
    location: "Home Promotional Banner",
    displayOrder: 2,
    status: "Active",
    openInNewTab: false,
    startDate: new Date(Date.now() - 24 * 60 * 60 * 1000), // yesterday
    endDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // 1 year from now
    createdBy: "System",
    lastUpdatedBy: "System"
  },
  // 3. Home Bottom Banner
  {
    title: "Switch to Clean Solar Energy Today!",
    subtitle: "ZERO DOWN INVESTMENT",
    description: "Take control of your utility bills by generating clean, green power from your roof. We handle engineering, licensing, permitting, and installation.",
    buttonText: "Request Free Site Survey",
    buttonUrl: "/contact",
    desktopImage: "https://images.unsplash.com/photo-1508514177221-188b1cf16e9d?w=1600&q=80",
    tabletImage: "https://images.unsplash.com/photo-1508514177221-188b1cf16e9d?w=1024&q=80",
    mobileImage: "https://images.unsplash.com/photo-1508514177221-188b1cf16e9d?w=640&q=80",
    location: "Home Bottom Banner",
    displayOrder: 1,
    status: "Active",
    openInNewTab: false,
    startDate: new Date(Date.now() - 24 * 60 * 60 * 1000), // yesterday
    endDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // 1 year from now
    createdBy: "System",
    lastUpdatedBy: "System"
  },
  // 4. Shop Page Top Banner
  {
    title: "Advanced Photovoltaic Hardware Catalog",
    subtitle: "PROMOTION ON INDUSTRIAL PANELS",
    description: "Upgrade or design your next energy project with industrial-grade panels, pure sine inverters, solar charge controllers, and mounting brackets.",
    buttonText: "Explore Hardware",
    buttonUrl: "/shop",
    desktopImage: "https://images.unsplash.com/photo-1509391366360-2e959784a276?w=1200&q=80",
    tabletImage: "https://images.unsplash.com/photo-1509391366360-2e959784a276?w=1024&q=80",
    mobileImage: "https://images.unsplash.com/photo-1509391366360-2e959784a276?w=640&q=80",
    location: "Shop Page Top Banner",
    displayOrder: 1,
    status: "Active",
    openInNewTab: false,
    startDate: new Date(Date.now() - 24 * 60 * 60 * 1000), // yesterday
    endDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // 1 year from now
    createdBy: "System",
    lastUpdatedBy: "System"
  },
  // 5. Shop Sidebar Banner
  {
    title: "Smart Charge Controllers",
    subtitle: "TRENDING TECH",
    description: "Optimize MPPT charger efficiency up to 99%. Extended system life cycles.",
    buttonText: "Browse Chargers",
    buttonUrl: "/shop",
    desktopImage: "https://images.unsplash.com/photo-1558441719-ff34b0524a24?w=600&q=80",
    tabletImage: "https://images.unsplash.com/photo-1558441719-ff34b0524a24?w=600&q=80",
    mobileImage: "https://images.unsplash.com/photo-1558441719-ff34b0524a24?w=400&q=80",
    location: "Shop Sidebar Banner",
    displayOrder: 1,
    status: "Active",
    openInNewTab: false,
    startDate: new Date(Date.now() - 24 * 60 * 60 * 1000), // yesterday
    endDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // 1 year from now
    createdBy: "System",
    lastUpdatedBy: "System"
  },
  // 6. Product Details Banner
  {
    title: "Need Custom Solar Integration?",
    subtitle: "SOLYUG INTEGRATION DECK",
    description: "We offer complete hybrid engineering blueprints and bill-of-materials calculations.",
    buttonText: "Consult Expert",
    buttonUrl: "/contact",
    desktopImage: "https://images.unsplash.com/photo-1620714223084-8fcacc6dfd8d?w=800&q=80",
    tabletImage: "https://images.unsplash.com/photo-1620714223084-8fcacc6dfd8d?w=600&q=80",
    mobileImage: "https://images.unsplash.com/photo-1620714223084-8fcacc6dfd8d?w=400&q=80",
    location: "Product Details Banner",
    displayOrder: 1,
    status: "Active",
    openInNewTab: false,
    startDate: new Date(Date.now() - 24 * 60 * 60 * 1000), // yesterday
    endDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // 1 year from now
    createdBy: "System",
    lastUpdatedBy: "System"
  },
  // 7. Blog Banner
  {
    title: "Solyug Energy & Sustainability Blog",
    subtitle: "GUIDES AND CASE STUDIES",
    description: "Stay updated on the latest solar technologies, net metering guides, battery storage calculations, and energy conservation best practices.",
    buttonText: "Explore Articles",
    buttonUrl: "/blog",
    desktopImage: "https://images.unsplash.com/photo-1508514177221-188b1cf16e9d?w=1200&q=80",
    tabletImage: "https://images.unsplash.com/photo-1508514177221-188b1cf16e9d?w=1024&q=80",
    mobileImage: "https://images.unsplash.com/photo-1508514177221-188b1cf16e9d?w=640&q=80",
    location: "Blog Banner",
    displayOrder: 1,
    status: "Active",
    openInNewTab: false,
    startDate: new Date(Date.now() - 24 * 60 * 60 * 1000), // yesterday
    endDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // 1 year from now
    createdBy: "System",
    lastUpdatedBy: "System"
  }
];

async function run() {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/solyug-admin';
  console.log(`Connecting to MongoDB at: ${uri}`);
  await mongoose.connect(uri);

  console.log('Clearing existing banners...');
  await Banner.deleteMany({});

  console.log('Seeding new active banners...');
  const result = await Banner.insertMany(BANNERS_DATA);
  console.log(`Successfully seeded ${result.length} banners.`);

  await mongoose.disconnect();
}

run().catch(console.error);
