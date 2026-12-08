const express = require('express');
const {
  getDashboardStats,
  listAllOrders,
  updateOrderStatus,
  listAllUsers,
  updateUserRole,
} = require('../controllers/adminController');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(protect, authorizeRoles('admin'));

router.get('/stats', getDashboardStats);
router.get('/orders', listAllOrders);
router.patch('/orders/:id/status', updateOrderStatus);
router.get('/users', listAllUsers);
router.patch('/users/:id/role', updateUserRole);

module.exports = router;
