import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api, { getErrorMessage } from '../api/axios';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const StoreContext = createContext(null);

const EMPTY_CART = { items: [], itemCount: 0, subtotal: 0 };

export function StoreProvider({ children }) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [cart, setCart] = useState(EMPTY_CART);
  const [wishlist, setWishlist] = useState([]);
  const [syncing, setSyncing] = useState(false);

  const refreshStoreState = useCallback(async () => {
    if (!user) {
      setCart(EMPTY_CART);
      setWishlist([]);
      return;
    }
    setSyncing(true);
    try {
      const [cartRes, wishlistRes] = await Promise.all([api.get('/cart'), api.get('/wishlist')]);
      setCart(cartRes.data.cart || EMPTY_CART);
      setWishlist(wishlistRes.data.products || []);
    } catch {
      // Keep UI usable even if background sync fails
    } finally {
      setSyncing(false);
    }
  }, [user]);

  useEffect(() => {
    refreshStoreState();
  }, [refreshStoreState]);

  const wishlistIdSet = useMemo(() => new Set(wishlist.map((p) => p._id)), [wishlist]);

  const addToCart = useCallback(
    async (productId, quantity = 1) => {
      if (!user) {
        showToast('Please sign in to add items to your cart.', 'info');
        return false;
      }
      try {
        const { data } = await api.post('/cart', { productId, quantity });
        setCart(data.cart);
        showToast('Added to cart.', 'success');
        return true;
      } catch (err) {
        showToast(getErrorMessage(err, 'Could not add item to cart.'), 'error');
        return false;
      }
    },
    [user, showToast]
  );

  const updateCartQuantity = useCallback(
    async (productId, quantity) => {
      try {
        const { data } = await api.put(`/cart/${productId}`, { quantity });
        setCart(data.cart);
      } catch (err) {
        showToast(getErrorMessage(err, 'Could not update cart quantity.'), 'error');
      }
    },
    [showToast]
  );

  const removeFromCart = useCallback(
    async (productId) => {
      try {
        const { data } = await api.delete(`/cart/${productId}`);
        setCart(data.cart);
        showToast('Removed from cart.', 'info');
      } catch (err) {
        showToast(getErrorMessage(err, 'Could not remove item.'), 'error');
      }
    },
    [showToast]
  );

  const toggleWishlist = useCallback(
    async (productId) => {
      if (!user) {
        showToast('Please sign in to save items to your wishlist.', 'info');
        return;
      }
      const exists = wishlistIdSet.has(productId);
      try {
        const { data } = exists
          ? await api.delete(`/wishlist/${productId}`)
          : await api.post(`/wishlist/${productId}`);
        setWishlist(data.products || []);
        showToast(exists ? 'Removed from wishlist.' : 'Saved to wishlist.', 'success');
      } catch (err) {
        showToast(getErrorMessage(err, 'Could not update wishlist.'), 'error');
      }
    },
    [user, wishlistIdSet, showToast]
  );

  const clearLocalCart = useCallback(() => {
    setCart(EMPTY_CART);
  }, []);

  return (
    <StoreContext.Provider
      value={{
        cart,
        wishlist,
        wishlistIdSet,
        syncing,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        toggleWishlist,
        clearLocalCart,
        refreshStoreState,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used within StoreProvider');
  return ctx;
}
