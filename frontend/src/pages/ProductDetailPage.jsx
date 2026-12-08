import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Heart, ShoppingCart, Store } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency } from '../utils/helpers';

export default function ProductDetailPage() {
  const { id } = useParams();
  const { addToCart, toggleWishlist, wishlistIdSet } = useStore();
  const { showToast } = useToast();

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    setLoading(true);
    api
      .get(`/products/${id}`)
      .then(({ data }) => setProduct(data.product))
      .catch((err) => showToast(getErrorMessage(err, 'Product not found.'), 'error'))
      .finally(() => setLoading(false));
  }, [id, showToast]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h2 className="text-xl font-bold text-slate-900">Product not found</h2>
        <Link
          to="/"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to storefront
        </Link>
      </div>
    );
  }

  const isWishlisted = wishlistIdSet.has(product._id);
  const outOfStock = product.stock < 1;

  const handleAdd = async () => {
    setAdding(true);
    await addToCart(product._id, quantity);
    setAdding(false);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-indigo-600"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to products
      </Link>

      <div className="mt-6 grid grid-cols-1 gap-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs md:grid-cols-2 lg:p-10">
        <div className="overflow-hidden rounded-2xl bg-slate-100">
          <img
            src={product.imageUrl}
            alt={product.name}
            className="h-full max-h-[460px] w-full object-cover"
          />
        </div>

        <div className="flex flex-col">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
              {product.category}
            </span>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                outOfStock
                  ? 'bg-rose-100 text-rose-700'
                  : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              {outOfStock ? 'Out of stock' : `${product.stock} in stock`}
            </span>
          </div>

          <h1 className="mt-4 text-2xl font-bold text-slate-900 sm:text-3xl">{product.name}</h1>

          {product.seller?.name && (
            <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-slate-500">
              <Store className="h-4 w-4 text-slate-400" />
              Sold by <span className="font-medium text-slate-700">{product.seller.name}</span>
            </p>
          )}

          <p className="mt-4 text-3xl font-extrabold text-slate-900">
            {formatCurrency(product.price)}
          </p>

          <p className="mt-4 leading-relaxed text-slate-600">{product.description}</p>

          <div className="mt-auto pt-8">
            {!outOfStock && (
              <div className="mb-4 flex items-center gap-3">
                <label className="text-sm font-medium text-slate-700">Quantity</label>
                <div className="inline-flex items-center rounded-xl border border-slate-300">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="px-3 py-1.5 text-slate-700 hover:bg-slate-100"
                  >
                    -
                  </button>
                  <span className="px-4 py-1.5 text-sm font-semibold">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(product.stock, q + 1))}
                    className="px-3 py-1.5 text-slate-700 hover:bg-slate-100"
                  >
                    +
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                disabled={outOfStock || adding}
                onClick={handleAdd}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                <ShoppingCart className="h-4 w-4" />
                {outOfStock ? 'Out of Stock' : adding ? 'Adding...' : 'Add to Cart'}
              </button>

              <button
                type="button"
                onClick={() => toggleWishlist(product._id)}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Heart
                  className={`h-4 w-4 ${
                    isWishlisted ? 'fill-rose-500 text-rose-500' : 'text-slate-600'
                  }`}
                />
                {isWishlisted ? 'Wishlisted' : 'Save to Wishlist'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
