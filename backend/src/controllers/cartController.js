const Cart = require('../models/Cart');
const Product = require('../models/Product');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

function formatCart(cartDoc) {
  const rawItems = cartDoc?.items || [];
  const validItems = rawItems.filter((item) => item.product && item.product._id);

  let itemCount = 0;
  let subtotal = 0;

  const items = validItems.map((item) => {
    const lineTotal = Number((item.product.price * item.quantity).toFixed(2));
    itemCount += item.quantity;
    subtotal += lineTotal;
    return {
      product: item.product,
      quantity: item.quantity,
      lineTotal,
    };
  });

  return {
    items,
    itemCount,
    subtotal: Number(subtotal.toFixed(2)),
  };
}

async function fetchFormattedCart(userId) {
  const cart = await Cart.findOne({ user: userId })
    .populate({
      path: 'items.product',
      select: 'name price category stock imageUrl seller',
      populate: { path: 'seller', select: 'name' },
    })
    .lean();

  return formatCart(cart);
}

const getCart = asyncHandler(async (req, res) => {
  const cart = await fetchFormattedCart(req.user._id);
  res.status(200).json({
    success: true,
    cart,
  });
});

const addToCart = asyncHandler(async (req, res) => {
  const { productId, quantity = 1 } = req.body;
  const qty = Number(quantity);

  if (!productId) {
    throw new ApiError(400, 'productId is required.');
  }
  if (!Number.isInteger(qty) || qty < 1) {
    throw new ApiError(400, 'Quantity must be a positive integer.');
  }

  const product = await Product.findById(productId).select('stock name').lean();
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }
  if (product.stock < 1) {
    throw new ApiError(400, `${product.name} is currently out of stock.`);
  }

  let cart = await Cart.findOne({ user: req.user._id });
  if (!cart) {
    cart = new Cart({ user: req.user._id, items: [] });
  }

  const existingItem = cart.items.find(
    (item) => item.product.toString() === product._id.toString()
  );
  const targetQty = (existingItem ? existingItem.quantity : 0) + qty;

  if (targetQty > product.stock) {
    throw new ApiError(
      400,
      `Only ${product.stock} unit(s) of ${product.name} available in stock.`
    );
  }

  if (existingItem) {
    existingItem.quantity = targetQty;
  } else {
    cart.items.push({ product: product._id, quantity: qty });
  }

  await cart.save();
  const formatted = await fetchFormattedCart(req.user._id);

  res.status(200).json({
    success: true,
    cart: formatted,
  });
});

const updateCartItemQuantity = asyncHandler(async (req, res) => {
  const { productId } = req.params;
  const qty = Number(req.body.quantity);

  if (!Number.isInteger(qty) || qty < 0) {
    throw new ApiError(400, 'Quantity must be a non-negative integer.');
  }

  const cart = await Cart.findOne({ user: req.user._id });
  if (!cart) {
    throw new ApiError(404, 'Cart not found.');
  }

  const itemIndex = cart.items.findIndex((item) => item.product.toString() === productId);
  if (itemIndex === -1) {
    throw new ApiError(404, 'Item not found in cart.');
  }

  if (qty === 0) {
    cart.items.splice(itemIndex, 1);
  } else {
    const product = await Product.findById(productId).select('stock name').lean();
    if (!product) {
      cart.items.splice(itemIndex, 1);
      await cart.save();
      throw new ApiError(404, 'Product no longer exists.');
    }
    if (qty > product.stock) {
      throw new ApiError(
        400,
        `Only ${product.stock} unit(s) of ${product.name} available in stock.`
      );
    }
    cart.items[itemIndex].quantity = qty;
  }

  await cart.save();
  const formatted = await fetchFormattedCart(req.user._id);

  res.status(200).json({
    success: true,
    cart: formatted,
  });
});

const removeCartItem = asyncHandler(async (req, res) => {
  const { productId } = req.params;

  await Cart.findOneAndUpdate(
    { user: req.user._id },
    { $pull: { items: { product: productId } } },
    { new: true }
  );

  const formatted = await fetchFormattedCart(req.user._id);
  res.status(200).json({
    success: true,
    cart: formatted,
  });
});

const clearCart = asyncHandler(async (req, res) => {
  await Cart.findOneAndUpdate(
    { user: req.user._id },
    { $set: { items: [] } },
    { new: true }
  );

  res.status(200).json({
    success: true,
    cart: { items: [], itemCount: 0, subtotal: 0 },
  });
});

module.exports = {
  getCart,
  addToCart,
  updateCartItemQuantity,
  removeCartItem,
  clearCart,
};
