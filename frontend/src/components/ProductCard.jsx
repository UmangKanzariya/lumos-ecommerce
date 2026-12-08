import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, ShoppingCart } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatCurrency } from '../utils/helpers';

export default function ProductCard({ product }) {
  const { addToCart, toggleWishlist, wishlistIdSet } = useStore();
  const [adding, setAdding] = useState(false);

  const isWishlisted = wishlistIdSet.has(product._id);
  const outOfStock = product.stock < 1;

  const handleAdd = async () => {
    setAdding(true);
    await addToCart(product._id, 1);
    setAdding(false);
  };

  return (
    <div className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative aspect-4/3 overflow-hidden bg-slate-100">
        <Link to={`/products/${product._id}`} className="block h-full w-full">
          <img
            src={product.imageUrl}
            alt={product.name}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
            loading="lazy"
          />
        </Link>

        <button
          type="button"
          onClick={() => toggleWishlist(product._id)}
          className="absolute top-3 right-3 rounded-full bg-white/90 p-2 shadow-sm backdrop-blur transition hover:scale-105"
          aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
        >
          <Heart
            className={`h-4 w-4 ${
              isWishlisted ? 'fill-rose-500 text-rose-500' : 'text-slate-600'
            }`}
          />
        </button>

        <span className="absolute top-3 left-3 rounded-full bg-slate-900/80 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">
          {product.category}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <Link to={`/products/${product._id}`} className="hover:text-indigo-600">
          <h3 className="line-clamp-1 text-base font-semibold text-slate-900">{product.name}</h3>
        </Link>
        <p className="mt-1 line-clamp-2 text-xs text-slate-500">{product.description}</p>

        <div className="mt-auto pt-4">
          <div className="flex items-center justify-between">
            <span className="text-lg font-bold text-slate-900">{formatCurrency(product.price)}</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                outOfStock
                  ? 'bg-rose-100 text-rose-700'
                  : product.stock <= 5
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              {outOfStock ? 'Out of stock' : `${product.stock} left`}
            </span>
          </div>

          <button
            type="button"
            disabled={outOfStock || adding}
            onClick={handleAdd}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            <ShoppingCart className="h-4 w-4" />
            {outOfStock ? 'Unavailable' : adding ? 'Adding...' : 'Add to Cart'}
          </button>
        </div>
      </div>
    </div>
  );
}
