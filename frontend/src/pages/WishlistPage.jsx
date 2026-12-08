import { Link } from 'react-router-dom';
import { Heart, ShoppingCart, Trash2 } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatCurrency } from '../utils/helpers';

export default function WishlistPage() {
  const { wishlist, toggleWishlist, addToCart } = useStore();

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex items-center justify-between border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Wishlist</h1>
          <p className="text-sm text-slate-500">{wishlist.length} saved item(s)</p>
        </div>
        <Link to="/" className="text-sm font-semibold text-indigo-600 hover:underline">
          Continue Shopping
        </Link>
      </div>

      {wishlist.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-slate-200 bg-white p-12 text-center">
          <Heart className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-lg font-semibold text-slate-800">Your wishlist is empty</p>
          <p className="mt-1 text-sm text-slate-500">
            Save products you like while browsing to purchase them later.
          </p>
          <Link
            to="/"
            className="mt-4 inline-block rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Browse Catalog
          </Link>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {wishlist.map((product) => (
            <div
              key={product._id}
              className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
            >
              <Link to={`/products/${product._id}`} className="aspect-4/3 bg-slate-100">
                <img
                  src={product.imageUrl}
                  alt={product.name}
                  className="h-full w-full object-cover"
                />
              </Link>
              <div className="flex flex-1 flex-col p-4">
                <span className="text-xs font-medium text-indigo-600">{product.category}</span>
                <Link
                  to={`/products/${product._id}`}
                  className="mt-1 font-semibold text-slate-900 hover:text-indigo-600"
                >
                  {product.name}
                </Link>
                <p className="mt-2 text-lg font-bold text-slate-900">
                  {formatCurrency(product.price)}
                </p>

                <div className="mt-auto flex gap-2 pt-4">
                  <button
                    type="button"
                    disabled={product.stock < 1}
                    onClick={() => addToCart(product._id, 1)}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:bg-slate-300"
                  >
                    <ShoppingCart className="h-4 w-4" />
                    {product.stock < 1 ? 'Out of stock' : 'Add to Cart'}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleWishlist(product._id)}
                    className="rounded-xl border border-rose-200 p-2 text-rose-600 hover:bg-rose-50"
                    title="Remove from wishlist"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
