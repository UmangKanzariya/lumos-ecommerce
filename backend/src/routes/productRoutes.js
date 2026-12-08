const express = require('express');
const {
  listProducts,
  listCategories,
  listMyProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
} = require('../controllers/productController');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');
const { uploadProductImage } = require('../middleware/uploadMiddleware');

const router = express.Router();

router.get('/', listProducts);
router.get('/categories', listCategories);
router.get('/mine', protect, authorizeRoles('sales', 'admin'), listMyProducts);
router.get('/:id', getProductById);

router.post('/', protect, authorizeRoles('sales', 'admin'), uploadProductImage, createProduct);
router.put('/:id', protect, authorizeRoles('sales', 'admin'), uploadProductImage, updateProduct);
router.delete('/:id', protect, authorizeRoles('sales', 'admin'), deleteProduct);

module.exports = router;
