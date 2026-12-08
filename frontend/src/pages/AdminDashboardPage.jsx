import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BarChart3,
  Edit2,
  Package,
  PlusCircle,
  ShoppingBag,
  Trash2,
  Users,
} from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import Pagination from '../components/Pagination';
import ProductFormModal from '../components/ProductFormModal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate } from '../utils/helpers';

const ORDER_STATUSES = ['processing', 'shipped', 'delivered', 'cancelled'];
const USER_ROLES = ['user', 'sales', 'admin'];

export default function AdminDashboardPage() {
  const { user: currentUser } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState('orders');
  const [stats, setStats] = useState(null);

  const [orders, setOrders] = useState([]);
  const [ordersPagination, setOrdersPagination] = useState({ page: 1, totalPages: 1 });
  const [ordersPage, setOrdersPage] = useState(1);
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');

  const [products, setProducts] = useState([]);
  const [productsPagination, setProductsPagination] = useState({ page: 1, totalPages: 1 });
  const [productsPage, setProductsPage] = useState(1);

  const [users, setUsers] = useState([]);
  const [usersPagination, setUsersPagination] = useState({ page: 1, totalPages: 1 });
  const [usersPage, setUsersPage] = useState(1);
  const [userKeyword, setUserKeyword] = useState('');

  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    const actionParam = searchParams.get('action');
    if (tabParam === 'products' || actionParam === 'new') {
      setActiveTab('products');
      if (actionParam === 'new') {
        setEditingProduct(null);
        setModalOpen(true);
      }
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const fetchStats = useCallback(async () => {
    try {
      const { data } = await api.get('/admin/stats');
      setStats(data.stats);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load sales stats.'), 'error');
    }
  }, [showToast]);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/admin/orders', {
        params: { page: ordersPage, limit: 10, orderStatus: orderStatusFilter },
      });
      setOrders(data.orders || []);
      setOrdersPagination(data.pagination || { page: 1, totalPages: 1 });
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load orders.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [ordersPage, orderStatusFilter, showToast]);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/products', {
        params: { page: productsPage, limit: 10 },
      });
      setProducts(data.products || []);
      setProductsPagination(data.pagination || { page: 1, totalPages: 1 });
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load products.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [productsPage, showToast]);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page: usersPage, limit: 15 };
      if (userKeyword.trim()) params.keyword = userKeyword.trim();
      const { data } = await api.get('/admin/users', { params });
      setUsers(data.users || []);
      setUsersPagination(data.pagination || { page: 1, totalPages: 1 });
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load users.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [usersPage, userKeyword, showToast]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  useEffect(() => {
    if (activeTab === 'orders') fetchOrders();
    else if (activeTab === 'products') fetchProducts();
    else fetchUsers();
  }, [activeTab, fetchOrders, fetchProducts, fetchUsers]);

  const handleOrderStatusChange = async (orderId, nextStatus) => {
    try {
      await api.patch(`/admin/orders/${orderId}/status`, { orderStatus: nextStatus });
      showToast('Order status updated.', 'success');
      fetchOrders();
      fetchStats();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to update order status.'), 'error');
    }
  };

  const handleRoleChange = async (userId, nextRole) => {
    try {
      await api.patch(`/admin/users/${userId}/role`, { role: nextRole });
      showToast('User role updated.', 'success');
      fetchUsers();
      fetchStats();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to update user role.'), 'error');
    }
  };

  const handleDeleteProduct = async (productId) => {
    if (!window.confirm('Delete this product permanently?')) return;
    try {
      await api.delete(`/products/${productId}`);
      showToast('Product deleted.', 'success');
      fetchProducts();
      fetchStats();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to delete product.'), 'error');
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Admin Console</h1>
          <p className="text-sm text-slate-500">
            Full platform control across sales metrics, orders, all products, and user roles.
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

      {stats && (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold uppercase">Total Sales</span>
              <BarChart3 className="h-5 w-5 text-indigo-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {formatCurrency(stats.totalSalesRevenue)}
            </p>
            <p className="mt-1 text-xs text-slate-500">{stats.paidOrders} paid order(s)</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold uppercase">Total Orders</span>
              <Package className="h-5 w-5 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">{stats.totalOrders}</p>
            <p className="mt-1 text-xs text-slate-500">
              {stats.ordersByStatus?.processing || 0} processing · {stats.ordersByStatus?.delivered || 0}{' '}
              delivered
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold uppercase">Catalog Products</span>
              <ShoppingBag className="h-5 w-5 text-amber-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">{stats.totalProducts}</p>
            <p className="mt-1 text-xs text-slate-500">Across all sellers</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold uppercase">Registered Users</span>
              <Users className="h-5 w-5 text-violet-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">{stats.totalUsers}</p>
            <p className="mt-1 text-xs text-slate-500">
              {stats.usersByRole?.admin || 0} admin · {stats.usersByRole?.sales || 0} sales ·{' '}
              {stats.usersByRole?.user || 0} users
            </p>
          </div>
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-2 border-b border-slate-200">
        {[
          { key: 'orders', label: 'All Orders', icon: Package },
          { key: 'products', label: 'All Products', icon: ShoppingBag },
          { key: 'users', label: 'Users & Roles', icon: Users },
        ].map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === key
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {activeTab === 'orders' && (
        <div className="mt-4 flex items-center justify-end">
          <select
            value={orderStatusFilter}
            onChange={(e) => {
              setOrderStatusFilter(e.target.value);
              setOrdersPage(1);
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="all">All Statuses</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.toUpperCase()}
              </option>
            ))}
          </select>
        </div>
      )}

      {activeTab === 'users' && (
        <div className="mt-4 flex items-center justify-end">
          <input
            type="text"
            value={userKeyword}
            onChange={(e) => {
              setUserKeyword(e.target.value);
              setUsersPage(1);
            }}
            placeholder="Search users by name or email..."
            className="w-full max-w-xs rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
          />
        </div>
      )}

      {loading ? (
        <div className="flex min-h-[35vh] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
        </div>
      ) : activeTab === 'orders' ? (
        <>
          <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((order) => (
                  <tr key={order._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-mono text-xs font-semibold text-slate-900">
                        #{order._id.slice(-8)}
                      </p>
                      <p className="text-xs text-slate-500">{formatDate(order.createdAt)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">
                        {order.user?.name || order.shippingAddress?.fullName}
                      </p>
                      <p className="text-xs text-slate-500">{order.user?.email}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {order.items.map((item) => `${item.name} (×${item.quantity})`).join(', ')}
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900">
                      {formatCurrency(order.totalAmount)}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={order.orderStatus}
                        onChange={(e) => handleOrderStatusChange(order._id, e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold uppercase"
                      >
                        {ORDER_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={ordersPagination.page}
            totalPages={ordersPagination.totalPages}
            onPageChange={setOrdersPage}
          />
        </>
      ) : activeTab === 'products' ? (
        <>
          <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Seller</th>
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
                          className="h-11 w-11 rounded-lg bg-slate-100 object-cover"
                        />
                        <span className="font-semibold text-slate-900">{product.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {product.seller?.name || 'Unknown'}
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
                          onClick={() => handleDeleteProduct(product._id)}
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
      ) : (
        <>
          <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Joined</th>
                  <th className="px-4 py-3">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const isSelf = u._id === currentUser?.id;
                  return (
                    <tr key={u._id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {u.name}{' '}
                        {isSelf && (
                          <span className="ml-1 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] text-indigo-700">
                            YOU
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{u.email}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">{formatDate(u.createdAt)}</td>
                      <td className="px-4 py-3">
                        <select
                          disabled={isSelf}
                          value={u.role}
                          onChange={(e) => handleRoleChange(u._id, e.target.value)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold uppercase disabled:cursor-not-allowed disabled:bg-slate-100"
                        >
                          {USER_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r === 'sales' ? 'Sales Person' : r}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination
            page={usersPagination.page}
            totalPages={usersPagination.totalPages}
            onPageChange={setUsersPage}
          />
        </>
      )}

      <ProductFormModal
        isOpen={modalOpen}
        product={editingProduct}
        onClose={() => setModalOpen(false)}
        onSaved={() => {
          fetchProducts();
          fetchStats();
        }}
      />
    </div>
  );
}
