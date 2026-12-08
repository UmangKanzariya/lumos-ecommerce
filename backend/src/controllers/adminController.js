const { User, USER_ROLES } = require('../models/User');
const Product = require('../models/Product');
const { Order, ORDER_STATUSES } = require('../models/Order');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { escapeRegex, parsePagination } = require('../utils/queryHelpers');

const getDashboardStats = asyncHandler(async (req, res) => {
  const [orderStatsAgg, statusAgg, roleAgg, totalProducts, recentOrders] = await Promise.all([
    Order.aggregate([
      {
        $group: {
          _id: null,
          totalOrders: { $sum: 1 },
          paidOrders: {
            $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, 1, 0] },
          },
          totalSalesRevenue: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$paymentStatus', 'paid'] },
                    { $ne: ['$orderStatus', 'cancelled'] },
                  ],
                },
                '$totalAmount',
                0,
              ],
            },
          },
        },
      },
    ]),
    Order.aggregate([
      { $group: { _id: '$orderStatus', count: { $sum: 1 } } },
    ]),
    User.aggregate([
      { $group: { _id: '$role', count: { $sum: 1 } } },
    ]),
    Product.countDocuments(),
    Order.find()
      .sort({ createdAt: -1 })
      .limit(5)
      .populate('user', 'name email')
      .lean(),
  ]);

  const orderSummary = orderStatsAgg[0] || {
    totalOrders: 0,
    paidOrders: 0,
    totalSalesRevenue: 0,
  };

  const ordersByStatus = {};
  for (const status of ORDER_STATUSES) {
    ordersByStatus[status] = 0;
  }
  for (const entry of statusAgg) {
    ordersByStatus[entry._id] = entry.count;
  }

  const usersByRole = {};
  let totalUsers = 0;
  for (const role of USER_ROLES) {
    usersByRole[role] = 0;
  }
  for (const entry of roleAgg) {
    usersByRole[entry._id] = entry.count;
    totalUsers += entry.count;
  }

  res.status(200).json({
    success: true,
    stats: {
      totalSalesRevenue: Number((orderSummary.totalSalesRevenue || 0).toFixed(2)),
      totalOrders: orderSummary.totalOrders || 0,
      paidOrders: orderSummary.paidOrders || 0,
      totalProducts,
      totalUsers,
      ordersByStatus,
      usersByRole,
      recentOrders,
    },
  });
});

const listAllOrders = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, 10, 50);
  const filter = {};

  if (req.query.orderStatus && req.query.orderStatus !== 'all') {
    if (!ORDER_STATUSES.includes(req.query.orderStatus)) {
      throw new ApiError(400, 'Invalid orderStatus filter.');
    }
    filter.orderStatus = req.query.orderStatus;
  }

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .populate('user', 'name email role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Order.countDocuments(filter),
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

const updateOrderStatus = asyncHandler(async (req, res) => {
  const { orderStatus } = req.body;
  if (!ORDER_STATUSES.includes(orderStatus)) {
    throw new ApiError(400, `orderStatus must be one of: ${ORDER_STATUSES.join(', ')}`);
  }

  const order = await Order.findByIdAndUpdate(
    req.params.id,
    { $set: { orderStatus } },
    { new: true, runValidators: true }
  )
    .populate('user', 'name email role')
    .lean();

  if (!order) {
    throw new ApiError(404, 'Order not found.');
  }

  res.status(200).json({
    success: true,
    order,
  });
});

const listAllUsers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, 15, 50);
  const filter = {};

  if (req.query.role && req.query.role !== 'all') {
    if (!USER_ROLES.includes(req.query.role)) {
      throw new ApiError(400, 'Invalid role filter.');
    }
    filter.role = req.query.role;
  }

  if (req.query.keyword && String(req.query.keyword).trim()) {
    const safeRegex = new RegExp(escapeRegex(String(req.query.keyword).trim()), 'i');
    filter.$or = [{ name: safeRegex }, { email: safeRegex }];
  }

  const [users, total] = await Promise.all([
    User.find(filter)
      .select('_id name email role createdAt')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    users,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

const updateUserRole = asyncHandler(async (req, res) => {
  const { role } = req.body;
  if (!USER_ROLES.includes(role)) {
    throw new ApiError(400, `Role must be one of: ${USER_ROLES.join(', ')}`);
  }

  if (req.params.id === req.user._id.toString() && role !== 'admin') {
    throw new ApiError(400, 'You cannot remove your own admin role.');
  }

  const user = await User.findByIdAndUpdate(
    req.params.id,
    { $set: { role } },
    { new: true, runValidators: true }
  )
    .select('_id name email role createdAt')
    .lean();

  if (!user) {
    throw new ApiError(404, 'User not found.');
  }

  res.status(200).json({
    success: true,
    user,
  });
});

module.exports = {
  getDashboardStats,
  listAllOrders,
  updateOrderStatus,
  listAllUsers,
  updateUserRole,
};
