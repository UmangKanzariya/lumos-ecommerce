const Wishlist = require('../models/Wishlist');
const Product = require('../models/Product');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

async function getPopulatedWishlist(userId) {
  const wishlist = await Wishlist.findOne({ user: userId })
    .populate({
      path: 'products',
      select: 'name description price category stock imageUrl seller createdAt',
      populate: { path: 'seller', select: 'name email' },
    })
    .lean();

  if (!wishlist) {
    return [];
  }
  return (wishlist.products || []).filter(Boolean);
}

const getWishlist = asyncHandler(async (req, res) => {
  const products = await getPopulatedWishlist(req.user._id);
  res.status(200).json({
    success: true,
    products,
  });
});

const addToWishlist = asyncHandler(async (req, res) => {
  const { productId } = req.params;
  const product = await Product.findById(productId).select('_id').lean();
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }

  await Wishlist.findOneAndUpdate(
    { user: req.user._id },
    { $addToSet: { products: product._id } },
    { upsert: true, new: true }
  );

  const products = await getPopulatedWishlist(req.user._id);
  res.status(200).json({
    success: true,
    products,
  });
});

const removeFromWishlist = asyncHandler(async (req, res) => {
  const { productId } = req.params;

  await Wishlist.findOneAndUpdate(
    { user: req.user._id },
    { $pull: { products: productId } },
    { new: true }
  );

  const products = await getPopulatedWishlist(req.user._id);
  res.status(200).json({
    success: true,
    products,
  });
});

module.exports = {
  getWishlist,
  addToWishlist,
  removeFromWishlist,
};
