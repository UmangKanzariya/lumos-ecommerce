const Product = require('../models/Product');
const Cart = require('../models/Cart');
const Wishlist = require('../models/Wishlist');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const cloudinaryService = require('../config/cloudinary');
const { escapeRegex, parsePagination } = require('../utils/queryHelpers');

function buildProductFilter(query) {
  const filter = {};

  if (query.keyword && String(query.keyword).trim()) {
    const safeRegex = new RegExp(escapeRegex(String(query.keyword).trim()), 'i');
    filter.$or = [{ name: safeRegex }, { description: safeRegex }, { category: safeRegex }];
  }

  if (query.category && String(query.category).trim() && query.category !== 'all') {
    filter.category = new RegExp(`^${escapeRegex(String(query.category).trim())}$`, 'i');
  }

  const hasMin = query.minPrice !== undefined && query.minPrice !== '';
  const hasMax = query.maxPrice !== undefined && query.maxPrice !== '';
  if (hasMin || hasMax) {
    filter.price = {};
    if (hasMin) {
      const min = Number(query.minPrice);
      if (Number.isNaN(min) || min < 0) {
        throw new ApiError(400, 'minPrice must be a valid non-negative number.');
      }
      filter.price.$gte = min;
    }
    if (hasMax) {
      const max = Number(query.maxPrice);
      if (Number.isNaN(max) || max < 0) {
        throw new ApiError(400, 'maxPrice must be a valid non-negative number.');
      }
      filter.price.$lte = max;
    }
    if (hasMin && hasMax && filter.price.$gte > filter.price.$lte) {
      throw new ApiError(400, 'minPrice cannot exceed maxPrice.');
    }
  }

  return filter;
}

function getSortOption(sortKey) {
  switch (sortKey) {
    case 'price_asc':
      return { price: 1, createdAt: -1 };
    case 'price_desc':
      return { price: -1, createdAt: -1 };
    case 'newest':
    default:
      return { createdAt: -1 };
  }
}

function parseValidatedNumber(value, fieldName, { integer = false } = {}) {
  const num = Number(value);
  if (value === undefined || value === '' || Number.isNaN(num) || !Number.isFinite(num) || num < 0) {
    throw new ApiError(400, `${fieldName} must be a valid non-negative number.`);
  }
  if (integer && !Number.isInteger(num)) {
    throw new ApiError(400, `${fieldName} must be a whole integer.`);
  }
  return num;
}

function ensureProductOwnership(product, user) {
  if (user.role === 'admin') {
    return;
  }
  if (product.seller.toString() !== user._id.toString()) {
    throw new ApiError(403, 'Access denied. You can only manage your own products.');
  }
}

const listProducts = asyncHandler(async (req, res) => {
  const filter = buildProductFilter(req.query);
  const sort = getSortOption(req.query.sort);
  const { page, limit, skip } = parsePagination(req.query, 12, 50);

  const [products, total] = await Promise.all([
    Product.find(filter)
      .populate('seller', 'name email role')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Product.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    products,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

const listCategories = asyncHandler(async (req, res) => {
  const categories = await Product.distinct('category');
  const sorted = categories.filter(Boolean).sort((a, b) => a.localeCompare(b));
  res.status(200).json({
    success: true,
    categories: sorted,
  });
});

const listMyProducts = asyncHandler(async (req, res) => {
  const filter = buildProductFilter(req.query);
  filter.seller = req.user._id;
  const sort = getSortOption(req.query.sort);
  const { page, limit, skip } = parsePagination(req.query, 12, 50);

  const [products, total] = await Promise.all([
    Product.find(filter)
      .populate('seller', 'name email role')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Product.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    products,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

const getProductById = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id)
    .populate('seller', 'name email role')
    .lean();

  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }

  res.status(200).json({
    success: true,
    product,
  });
});

const createProduct = asyncHandler(async (req, res) => {
  const { name, description, price, category, stock } = req.body;

  if (!name || !String(name).trim()) {
    throw new ApiError(400, 'Product name is required.');
  }
  if (!description || !String(description).trim()) {
    throw new ApiError(400, 'Product description is required.');
  }
  if (!category || !String(category).trim()) {
    throw new ApiError(400, 'Product category is required.');
  }
  if (!req.file || !req.file.buffer) {
    throw new ApiError(400, 'Product image file is required.');
  }

  const parsedPrice = parseValidatedNumber(price, 'Price');
  const parsedStock = parseValidatedNumber(stock, 'Stock', { integer: true });

  const uploaded = await cloudinaryService.uploadImageBuffer(req.file.buffer);

  try {
    const product = await Product.create({
      name: String(name).trim(),
      description: String(description).trim(),
      price: parsedPrice,
      category: String(category).trim(),
      stock: parsedStock,
      imageUrl: uploaded.imageUrl,
      imagePublicId: uploaded.imagePublicId,
      seller: req.user._id,
    });

    await product.populate('seller', 'name email role');

    res.status(201).json({
      success: true,
      product,
    });
  } catch (err) {
    await cloudinaryService.deleteImageAsset(uploaded.imagePublicId).catch(() => {});
    throw err;
  }
});

const updateProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }

  ensureProductOwnership(product, req.user);

  const { name, description, price, category, stock } = req.body;
  if (name !== undefined) {
    if (!String(name).trim()) throw new ApiError(400, 'Product name cannot be empty.');
    product.name = String(name).trim();
  }
  if (description !== undefined) {
    if (!String(description).trim()) throw new ApiError(400, 'Description cannot be empty.');
    product.description = String(description).trim();
  }
  if (category !== undefined) {
    if (!String(category).trim()) throw new ApiError(400, 'Category cannot be empty.');
    product.category = String(category).trim();
  }
  if (price !== undefined) {
    product.price = parseValidatedNumber(price, 'Price');
  }
  if (stock !== undefined) {
    product.stock = parseValidatedNumber(stock, 'Stock', { integer: true });
  }

  let newUpload = null;
  const previousPublicId = product.imagePublicId;
  if (req.file && req.file.buffer) {
    newUpload = await cloudinaryService.uploadImageBuffer(req.file.buffer);
    product.imageUrl = newUpload.imageUrl;
    product.imagePublicId = newUpload.imagePublicId;
  }

  try {
    await product.save();
  } catch (err) {
    if (newUpload) {
      await cloudinaryService.deleteImageAsset(newUpload.imagePublicId).catch(() => {});
    }
    throw err;
  }

  if (newUpload && previousPublicId) {
    await cloudinaryService.deleteImageAsset(previousPublicId).catch(() => {});
  }

  await product.populate('seller', 'name email role');

  res.status(200).json({
    success: true,
    product,
  });
});

const deleteProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }

  ensureProductOwnership(product, req.user);

  await cloudinaryService.deleteImageAsset(product.imagePublicId).catch(() => {});
  await product.deleteOne();

  await Promise.all([
    Cart.updateMany({}, { $pull: { items: { product: product._id } } }),
    Wishlist.updateMany({}, { $pull: { products: product._id } }),
  ]);

  res.status(200).json({
    success: true,
    message: 'Product deleted successfully.',
  });
});

module.exports = {
  listProducts,
  listCategories,
  listMyProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
};
