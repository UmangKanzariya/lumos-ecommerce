require('dotenv').config();
const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const { User } = require('../models/User');
const Product = require('../models/Product');

const SEED_USERS = [
  {
    name: 'Admin User',
    email: process.env.SEED_ADMIN_EMAIL || 'admin@example.com',
    password: process.env.SEED_ADMIN_PASSWORD || 'Admin@1234',
    role: 'admin',
  },
  {
    name: 'Primary Sales Person',
    email: process.env.SEED_SALES_EMAIL || 'sales@example.com',
    password: process.env.SEED_SALES_PASSWORD || 'Sales@1234',
    role: 'sales',
  },
  {
    name: 'Secondary Sales Person',
    email: process.env.SEED_SALES2_EMAIL || 'sales2@example.com',
    password: process.env.SEED_SALES2_PASSWORD || 'Sales2@1234',
    role: 'sales',
  },
  {
    name: 'Demo Customer',
    email: process.env.SEED_USER_EMAIL || 'user@example.com',
    password: process.env.SEED_USER_PASSWORD || 'User@1234',
    role: 'user',
  },
];

function buildSampleProducts(primarySellerId, secondarySellerId) {
  return [
    {
      name: 'Studio Wireless Headphones',
      description: 'Active noise-cancelling over-ear headphones with 40-hour battery life and USB-C fast charging.',
      price: 4999,
      category: 'Audio',
      stock: 25,
      imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80',
      imagePublicId: 'seed/studio-headphones',
      seller: primarySellerId,
    },
    {
      name: 'Mechanical Tactile Keyboard',
      description: 'Compact 75% hot-swappable mechanical keyboard with aluminum frame and PBT keycaps.',
      price: 3499,
      category: 'Electronics',
      stock: 18,
      imageUrl: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=800&q=80',
      imagePublicId: 'seed/mechanical-keyboard',
      seller: primarySellerId,
    },
    {
      name: 'Minimalist Smart Watch',
      description: 'AMOLED fitness & notification smartwatch with heart-rate tracking and 7-day battery backup.',
      price: 5999,
      category: 'Wearables',
      stock: 15,
      imageUrl: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80',
      imagePublicId: 'seed/smart-watch',
      seller: primarySellerId,
    },
    {
      name: 'Ergonomic Laptop Stand',
      description: 'CNC anodized aluminum laptop riser engineered for neck comfort and airflow.',
      price: 1499,
      category: 'Home Office',
      stock: 40,
      imageUrl: 'https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?auto=format&fit=crop&w=800&q=80',
      imagePublicId: 'seed/laptop-stand',
      seller: primarySellerId,
    },
    {
      name: '4K USB-C Webcam',
      description: 'Crystal-clear 4K conference camera with dual noise-reducing microphones and privacy shutter.',
      price: 4299,
      category: 'Electronics',
      stock: 12,
      imageUrl: 'https://images.unsplash.com/photo-1587826080692-f439cd0b70da?auto=format&fit=crop&w=800&q=80',
      imagePublicId: 'seed/usb-webcam',
      seller: secondarySellerId,
    },
    {
      name: 'Leather Everyday Backpack',
      description: 'Water-resistant vegan leather commuter backpack with padded 16-inch laptop sleeve.',
      price: 2899,
      category: 'Accessories',
      stock: 20,
      imageUrl: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=800&q=80',
      imagePublicId: 'seed/leather-backpack',
      seller: secondarySellerId,
    },
    {
      name: 'Portable Bluetooth Speaker',
      description: '360-degree room-filling sound in an IPX7 waterproof matte fabric shell.',
      price: 2199,
      category: 'Audio',
      stock: 30,
      imageUrl: 'https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?auto=format&fit=crop&w=800&q=80',
      imagePublicId: 'seed/bluetooth-speaker',
      seller: secondarySellerId,
    },
    {
      name: 'Desk Ambient Light Bar',
      description: 'Stepless color-temperature LED monitor light bar with wireless rotary dimmer.',
      price: 1899,
      category: 'Home Office',
      stock: 22,
      imageUrl: 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=800&q=80',
      imagePublicId: 'seed/desk-light-bar',
      seller: secondarySellerId,
    },
  ];
}

async function runSeed() {
  await connectDB();

  const userMap = {};
  for (const userData of SEED_USERS) {
    let user = await User.findOne({ email: userData.email });
    if (!user) {
      user = await User.create(userData);
    }
    userMap[userData.email] = user;
  }

  const primarySales = userMap[SEED_USERS[1].email];
  const secondarySales = userMap[SEED_USERS[2].email];

  const existingProductsCount = await Product.countDocuments();
  if (existingProductsCount === 0) {
    await Product.insertMany(buildSampleProducts(primarySales._id, secondarySales._id));
  }

  console.log('Seed completed: demo role accounts and sample catalog are ready.');
  await mongoose.disconnect();
}

runSeed().catch(async (err) => {
  console.error('Seed failed:', err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
