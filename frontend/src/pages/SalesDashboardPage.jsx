import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Edit2, Package, PlusCircle, Store, Trash2 } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import Pagination from '../components/Pagination';
import ProductFormModal from '../components/ProductFormModal';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate } from '../utils/helpers';

export default function SalesDashboardPage() {
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState('products');
  const [products, setProducts] = useState([]);
  const [productsPagination, setProductsPagination] = useState({ page: 1, totalPages: 1 });
  const [productsPage, setProductsPage] = useState(1);

  const [orders, setOrders] = useState([]);
  const [ordersPagination, setOrdersPagination] = useState({ page: 1, totalPages: 1 });
  const [ordersPage, setOrdersPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);

  useEffect(() => {
    if (searchParams.get('action') === 'new') {
      setActiveTab('products');
      setEditingProduct(null);
      setModalOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const fetchMyProducts = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/products/mine', {
        params: { page: productsPage, limit: 10 },
      });
      setProducts(data.products || []);
      setProductsPagination(data.pagination || { page: 1, totalPages: 1 });
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load your products.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [productsPage, showToast]);

  const fetchSalesOrders = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/orders/sales-orders', {
        params: { page: ordersPage, limit: 10 },
      });
      setOrders(data.orders || []);
      setOrdersPagination(data.pagination || { page: 1, totalPages: 1 });
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load sales orders.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [ordersPage, showToast]);

  useEffect(() => {
    if (activeTab === 'products') {
      fetchMyProducts();
    } else {
      fetchSalesOrders();
    }
  }, [activeTab, fetchMyProducts, fetchSalesOrders]);

  const handleDelete = async (productId) => {
    if (!window.confirm('Delete this product permanently?')) return;
    try {
      await api.delete(`/products/${productId}`);
      showToast('Product deleted.', 'success');
      fetchMyProducts();
    } catch (err) {
      showToast(getErrorMessage(err, 'Could not delete product.'), 'error');
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Sales Person Dashboard</h1>
          <p className="text-sm text-slate-500">
            Manage your own product listings and track orders containing your products.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingProduct(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          <PlusCircle className="h-4 w-4" />
          Add Product
        </button>
      </div>

      <div className="mt-5 flex gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('products')}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            activeTab === 'products'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Store className="h-4 w-4" />
          My Products
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('orders')}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            activeTab === 'orders'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Package className="h-4 w-4" />
          My Product Orders
        </button>
      </div>

      {loading ? (
        <div className="flex min-h-[35vh] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
        </div>
      ) : activeTab === 'products' ? (
        products.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-10 text-center">
            <p className="text-base font-semibold text-slate-800">No products created yet</p>
            <p className="mt-1 text-sm text-slate-500">
              Click &ldquo;Add Product&rdquo; to upload your first product to Cloudinary.
            </p>
          </div>
        ) : (
          <>
            <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Price</th>
                    <th className="px-4 py-3">Stock</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {products.map((product) => (
                    <tr key={product._id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <img
                            src={product.imageUrl}
                            alt={product.name}
                            className="h-12 w-12 rounded-lg bg-slate-100 object-cover"
                          />
                          <div>
                            <p className="font-semibold text-slate-900">{product.name}</p>
                            <p className="line-clamp-1 max-w-xs text-xs text-slate-500">
                              {product.description}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{product.category}</td>
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {formatCurrency(product.price)}
                      </td>
                      <td className="px-4 py-3">{product.stock}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProduct(product);
                              setModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(product._id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={productsPagination.page}
              totalPages={productsPagination.totalPages}
              onPageChange={setProductsPage}
            />
          </>
        )
      ) : orders.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-base font-semibold text-slate-800">No orders for your products yet</p>
        </div>
      ) : (
        <>
          <div className="mt-6 space-y-4">
            {orders.map((order) => (
              <div
                key={order._id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-400 uppercase">
                      Order #{order._id.slice(-8)} · {formatDate(order.createdAt)}
                    </p>
                    <p className="text-sm font-medium text-slate-700">
                      Buyer: {order.buyer?.name || order.shippingAddress?.fullName} (
                      {order.buyer?.email || 'N/A'})
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 uppercase">
                      {order.orderStatus}
                    </span>
                    <span className="text-sm font-bold text-slate-900">
                      Your Share: {formatCurrency(order.sellerTotal)}
                    </span>
                  </div>
                </div>

                <div className="mt-3 divide-y divide-slate-100">
                  {order.items.map((item, idx) => (
                    <div key={`${item.product}_${idx}`} className="flex items-center gap-3 py-2">
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className="h-10 w-10 rounded-lg bg-slate-100 object-cover"
                      />
                      <div className="flex-1 text-sm">
                        <p className="font-medium text-slate-900">{item.name}</p>
                        <p className="text-xs text-slate-500">
                          {formatCurrency(item.price)} × {item.quantity}
                        </p>
                      </div>
                      <span className="text-sm font-semibold text-slate-900">
                        {formatCurrency(item.price * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <Pagination
            page={ordersPagination.page}
            totalPages={ordersPagination.totalPages}
            onPageChange={setOrdersPage}
          />
        </>
      )}

      <ProductFormModal
        isOpen={modalOpen}
        product={editingProduct}
        onClose={() => setModalOpen(false)}
        onSaved={fetchMyProducts}
      />
    </div>
  );
}
