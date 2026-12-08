const Cart = require('../models/Cart');
const Product = require('../models/Product');
const { Order } = require('../models/Order');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination } = require('../utils/queryHelpers');
const razorpayService = require('../config/razorpay');

const REQUIRED_ADDRESS_FIELDS = ['fullName', 'phone', 'street', 'city', 'state', 'postalCode'];

function validateShippingAddress(address) {
  if (!address || typeof address !== 'object') {
    throw new ApiError(400, 'Shipping address is required.');
  }

  const sanitized = {};
  for (const field of REQUIRED_ADDRESS_FIELDS) {
    const val = address[field];
    if (!val || !String(val).trim()) {
      throw new ApiError(400, `Shipping address field '${field}' is required.`);
    }
    sanitized[field] = String(val).trim();
  }
  return sanitized;
}

async function loadValidatedCartForCheckout(userId) {
  const cart = await Cart.findOne({ user: userId }).populate({
    path: 'items.product',
    select: 'name price imageUrl stock seller',
  });

  if (!cart || !cart.items || cart.items.length === 0) {
    throw new ApiError(400, 'Your cart is empty.');
  }

  const orderItems = [];
  let totalAmount = 0;

  for (const entry of cart.items) {
    const product = entry.product;
    if (!product) {
      throw new ApiError(400, 'One or more products in your cart are no longer available.');
    }
    if (product.stock < entry.quantity) {
      throw new ApiError(
        400,
        `Insufficient stock for '${product.name}'. Available: ${product.stock}.`
      );
    }

    orderItems.push({
      product: product._id,
      seller: product.seller,
      name: product.name,
      price: product.price,
      imageUrl: product.imageUrl,
      quantity: entry.quantity,
    });

    totalAmount += product.price * entry.quantity;
  }

  totalAmount = Number(totalAmount.toFixed(2));
  if (totalAmount <= 0) {
    throw new ApiError(400, 'Order total must be greater than zero.');
  }

  return { orderItems, totalAmount };
}

async function restoreDecrementedStock(decremented) {
  await Promise.all(
    decremented.map(({ productId, quantity }) =>
      Product.findByIdAndUpdate(productId, { $inc: { stock: quantity } }).catch(() => {})
    )
  );
}

const createRazorpayOrder = asyncHandler(async (req, res) => {
  const { totalAmount } = await loadValidatedCartForCheckout(req.user._id);
  const amountInPaise = Math.round(totalAmount * 100);

  if (amountInPaise < 100) {
    throw new ApiError(400, 'Minimum checkout amount for Razorpay is ₹1.00.');
  }

  const razorpay = razorpayService.getRazorpayClient();
  const { keyId } = razorpayService.getRazorpayCredentials();

  const receipt = `lumos_${req.user._id.toString().slice(-6)}_${Date.now()}`;
  let rzpOrder;
  try {
    rzpOrder = await razorpay.orders.create({
      amount: amountInPaise,
      currency: 'INR',
      receipt,
    });
  } catch (err) {
    const gatewayMsg =
      err?.error?.description ||
      err?.message ||
      'Razorpay order creation failed. Verify RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.';
    throw new ApiError(502, `Payment gateway error: ${gatewayMsg}`);
  }

  res.status(200).json({
    success: true,
    razorpayOrderId: rzpOrder.id,
    amount: rzpOrder.amount,
    currency: rzpOrder.currency,
    keyId,
    totalAmount,
  });
});

const verifyPaymentAndCreateOrder = asyncHandler(async (req, res) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature, shippingAddress } = req.body;

  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    throw new ApiError(400, 'Razorpay payment verification fields are required.');
  }

  const isSignatureValid = razorpayService.verifyRazorpaySignature({
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
  });

  if (!isSignatureValid) {
    throw new ApiError(400, 'Payment signature verification failed. Order was not created.');
  }

  const existingOrder = await Order.findOne({ razorpayOrderId: razorpay_order_id }).lean();
  if (existingOrder) {
    if (existingOrder.user.toString() !== req.user._id.toString()) {
      throw new ApiError(403, 'Access denied for this payment reference.');
    }
    return res.status(200).json({
      success: true,
      alreadyProcessed: true,
      order: existingOrder,
    });
  }

  const sanitizedAddress = validateShippingAddress(shippingAddress);
  const { orderItems, totalAmount } = await loadValidatedCartForCheckout(req.user._id);

  // Atomically reserve stock for each item; roll back if any item runs out concurrently.
  const decremented = [];
  for (const item of orderItems) {
    const updated = await Product.findOneAndUpdate(
      { _id: item.product, stock: { $gte: item.quantity } },
      { $inc: { stock: -item.quantity } },
      { new: true }
    );
    if (!updated) {
      await restoreDecrementedStock(decremented);
      throw new ApiError(
        409,
        `Product '${item.name}' went out of stock during checkout. Payment was not finalized.`
      );
    }
    decremented.push({ productId: item.product, quantity: item.quantity });
  }

  let createdOrder;
  try {
    createdOrder = await Order.create({
      user: req.user._id,
      items: orderItems,
      totalAmount,
      shippingAddress: sanitizedAddress,
      paymentMethod: 'razorpay',
      paymentStatus: 'paid',
      orderStatus: 'processing',
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature,
    });
  } catch (err) {
    await restoreDecrementedStock(decremented);
    throw err;
  }

  await Cart.findOneAndUpdate({ user: req.user._id }, { $set: { items: [] } });

  const safeOrder = await Order.findById(createdOrder._id).lean();

  return res.status(201).json({
    success: true,
    order: safeOrder,
  });
});

const getMyOrders = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, 10, 50);

  const [orders, total] = await Promise.all([
    Order.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Order.countDocuments({ user: req.user._id }),
  ]);

  res.status(200).json({
    success: true,
    orders,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

const getSalesPersonOrders = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, 10, 50);
  const sellerId = req.user._id;

  const [result] = await Order.aggregate([
    { $match: { 'items.seller': sellerId } },
    { $sort: { createdAt: -1 } },
    {
      $facet: {
        orders: [
          { $skip: skip },
          { $limit: limit },
          {
            $lookup: {
              from: 'users',
              localField: 'user',
              foreignField: '_id',
              as: 'buyerDoc',
            },
          },
          { $unwind: { path: '$buyerDoc', preserveNullAndEmptyArrays: true } },
          {
            $addFields: {
              sellerItems: {
                $filter: {
                  input: '$items',
                  as: 'item',
                  cond: { $eq: ['$$item.seller', sellerId] },
                },
              },
            },
          },
          {
            $project: {
              _id: 1,
              orderStatus: 1,
              paymentStatus: 1,
              createdAt: 1,
              shippingAddress: 1,
              buyer: {
                _id: '$buyerDoc._id',
                name: '$buyerDoc.name',
                email: '$buyerDoc.email',
              },
              items: '$sellerItems',
              sellerTotal: {
                $reduce: {
                  input: '$sellerItems',
                  initialValue: 0,
                  in: { $add: ['$$value', { $multiply: ['$$this.price', '$$this.quantity'] }] },
                },
              },
            },
          },
        ],
        totalCount: [{ $count: 'count' }],
      },
    },
  ]);

  const orders = result?.orders || [];
  const total = result?.totalCount?.[0]?.count || 0;

  res.status(200).json({
    success: true,
    orders,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

module.exports = {
  createRazorpayOrder,
  verifyPaymentAndCreateOrder,
  getMyOrders,
  getSalesPersonOrders,
};
