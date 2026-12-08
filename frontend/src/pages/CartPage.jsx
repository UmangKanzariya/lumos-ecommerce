import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CreditCard, Minus, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, loadRazorpayScript } from '../utils/helpers';

const INITIAL_ADDRESS = {
  fullName: '',
  phone: '',
  street: '',
  city: '',
  state: '',
  postalCode: '',
};

export default function CartPage() {
  const { user } = useAuth();
  const { cart, updateCartQuantity, removeFromCart, clearLocalCart } = useStore();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [address, setAddress] = useState(() => ({
    ...INITIAL_ADDRESS,
    fullName: user?.name || '',
  }));
  const [checkingOut, setCheckingOut] = useState(false);

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (!cart.items.length) return;

    setCheckingOut(true);
    try {
      const scriptReady = await loadRazorpayScript();
      if (!scriptReady || !window.Razorpay) {
        showToast('Failed to load Razorpay Checkout SDK. Check your connection.', 'error');
        setCheckingOut(false);
        return;
      }

      const { data: orderData } = await api.post('/orders/create-razorpay-order');

      const options = {
        key: orderData.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID,
        amount: orderData.amount,
        currency: orderData.currency,
        name: 'LumosStore',
        description: `Order payment (${cart.itemCount} items)`,
        order_id: orderData.razorpayOrderId,
        prefill: {
          name: address.fullName,
          email: user?.email || '',
          contact: address.phone,
        },
        theme: { color: '#4f46e5' },
        handler: async (paymentResponse) => {
          try {
            await api.post('/orders/verify-payment', {
              razorpay_order_id: paymentResponse.razorpay_order_id,
              razorpay_payment_id: paymentResponse.razorpay_payment_id,
              razorpay_signature: paymentResponse.razorpay_signature,
              shippingAddress: address,
            });
            clearLocalCart();
            showToast('Payment verified and order placed successfully!', 'success');
            navigate('/orders');
          } catch (verifyErr) {
            showToast(
              getErrorMessage(verifyErr, 'Payment verification failed on server.'),
              'error'
            );
          } finally {
            setCheckingOut(false);
          }
        },
        modal: {
          ondismiss: () => {
            setCheckingOut(false);
            showToast('Payment checkout dismissed.', 'info');
          },
        },
      };

      const razorpayInstance = new window.Razorpay(options);
      razorpayInstance.on('payment.failed', (failure) => {
        setCheckingOut(false);
        showToast(
          failure?.error?.description || 'Razorpay test payment failed. Please try again.',
          'error'
        );
      });
      razorpayInstance.open();
    } catch (err) {
      setCheckingOut(false);
      showToast(getErrorMessage(err, 'Unable to initiate Razorpay checkout.'), 'error');
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex items-center justify-between border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Shopping Cart</h1>
          <p className="text-sm text-slate-500">{cart.itemCount || 0} item(s) in cart</p>
        </div>
        <Link to="/" className="text-sm font-semibold text-indigo-600 hover:underline">
          Continue Shopping
        </Link>
      </div>

      {!cart.items.length ? (
        <div className="mt-10 rounded-2xl border border-slate-200 bg-white p-12 text-center">
          <ShoppingCart className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-lg font-semibold text-slate-800">Your cart is empty</p>
          <p className="mt-1 text-sm text-slate-500">
            Add products from the catalog to proceed to checkout.
          </p>
          <Link
            to="/"
            className="mt-4 inline-block rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Explore Products
          </Link>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            {cart.items.map(({ product, quantity, lineTotal }) => (
              <div
                key={product._id}
                className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center"
              >
                <img
                  src={product.imageUrl}
                  alt={product.name}
                  className="h-24 w-24 rounded-xl bg-slate-100 object-cover"
                />
                <div className="flex-1">
                  <Link
                    to={`/products/${product._id}`}
                    className="font-semibold text-slate-900 hover:text-indigo-600"
                  >
                    {product.name}
                  </Link>
                  <p className="text-xs text-slate-500">{product.category}</p>
                  <p className="mt-1 text-sm font-bold text-slate-900">
                    {formatCurrency(product.price)}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="inline-flex items-center rounded-xl border border-slate-300">
                    <button
                      type="button"
                      onClick={() => updateCartQuantity(product._id, quantity - 1)}
                      className="p-2 text-slate-600 hover:bg-slate-100"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="px-3 text-sm font-semibold">{quantity}</span>
                    <button
                      type="button"
                      disabled={quantity >= product.stock}
                      onClick={() => updateCartQuantity(product._id, quantity + 1)}
                      className="p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                      aria-label="Increase quantity"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <span className="min-w-[80px] text-right text-sm font-bold text-slate-900">
                    {formatCurrency(lineTotal)}
                  </span>

                  <button
                    type="button"
                    onClick={() => removeFromCart(product._id)}
                    className="rounded-lg p-2 text-rose-600 hover:bg-rose-50"
                    aria-label="Remove item"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-5">
            <form
              onSubmit={handleCheckout}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
            >
              <h2 className="text-lg font-bold text-slate-900">Shipping &amp; Payment</h2>

              <div className="mt-4 space-y-3">
                <input
                  type="text"
                  required
                  placeholder="Full Name"
                  value={address.fullName}
                  onChange={(e) => setAddress({ ...address, fullName: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
                <input
                  type="tel"
                  required
                  placeholder="Phone Number"
                  value={address.phone}
                  onChange={(e) => setAddress({ ...address, phone: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
                <input
                  type="text"
                  required
                  placeholder="Street Address"
                  value={address.street}
                  onChange={(e) => setAddress({ ...address, street: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="City"
                    value={address.city}
                    onChange={(e) => setAddress({ ...address, city: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    required
                    placeholder="State"
                    value={address.state}
                    onChange={(e) => setAddress({ ...address, state: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <input
                  type="text"
                  required
                  placeholder="Postal Code"
                  value={address.postalCode}
                  onChange={(e) => setAddress({ ...address, postalCode: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="mt-6 border-t border-slate-100 pt-4 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Items ({cart.itemCount})</span>
                  <span>{formatCurrency(cart.subtotal)}</span>
                </div>
                <div className="mt-1 flex justify-between text-slate-600">
                  <span>Shipping</span>
                  <span className="font-medium text-emerald-600">Free</span>
                </div>
                <div className="mt-3 flex justify-between border-t border-slate-100 pt-3 text-base font-bold text-slate-900">
                  <span>Total Payable</span>
                  <span>{formatCurrency(cart.subtotal)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={checkingOut}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
              >
                <CreditCard className="h-4 w-4" />
                {checkingOut ? 'Processing Payment...' : 'Pay with Razorpay (Test Mode)'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
