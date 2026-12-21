"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";
import UserContext from "@/components/context/UserContext";
import { showActionToast } from "@/components/ui/ActionToast";

const API = process.env.NEXT_PUBLIC_API_URL || "https://api.applebd.com";

const CartContext = createContext(null);

// Storage keys
const CART_STORAGE_KEY = "AppleBD_cart";
const WISHLIST_STORAGE_KEY = "AppleBD_wishlist";

const getStorageItem = (key, defaultValue = null) => {
  if (typeof window === "undefined") return defaultValue;
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : defaultValue;
  } catch {
    return defaultValue;
  }
};

const setStorageItem = (key, value) => {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
};

// Serialise a selected-attributes map into a stable string for the cart key,
// so the same combined selection always dedupes and a different one is a new
// line. Blank values are ignored; keys are sorted for order-independence.
const serializeAttrs = (attributes) =>
  attributes && typeof attributes === "object"
    ? Object.entries(attributes)
        .filter(([, v]) => v != null && String(v).trim())
        .map(([k, v]) => `${k}:${v}`)
        .sort()
        .join(",")
    : "";

// Unique cart key: productId + selected color + size + combined attributes
export const makeCartKey = (productId, color, size, attributes) =>
  `${productId}__${color || ""}__${size || ""}__${serializeAttrs(attributes)}`;

// Item shape stored in localStorage — includes the product object so cart
// survives page reload without needing a batch API call.
const toSlimItem = (item) => ({
  product: item.product || null,
  productId: item.product?._id || item.product?.id || item.productId,
  quantity: item.quantity,
  selectedColor: item.selectedColor || null,
  selectedSize: item.selectedSize || null,
  selectedAttributes: item.selectedAttributes || null,
  selectedVariant: item.selectedVariant || null,
  variantId:
    item.selectedVariant?._id ||
    item.selectedVariant?.id ||
    item.variantId ||
    null,
  cartKey: item.cartKey,
});

// Effective unit price: variant price overrides product base price
const hasAnySelection = (item) =>
  !!(
    item.selectedColor ||
    item.selectedSize ||
    (item.selectedAttributes &&
      Object.keys(item.selectedAttributes).length > 0)
  );

export const getItemPrice = (item) => {
  const hasSelectedOption = hasAnySelection(item);
  const variantPrice = hasSelectedOption ? item.selectedVariant?.price : null;
  const basePrice = item.product?.price ?? 0;
  return variantPrice != null && variantPrice > 0 ? variantPrice : basePrice;
};

export const getItemCompareAtPrice = (item) => {
  const hasSelectedOption = hasAnySelection(item);
  const variantCompareAt = hasSelectedOption
    ? item.selectedVariant?.compareAtPrice
    : null;
  const baseCompareAt = item.product?.compareAtPrice ?? null;
  return variantCompareAt != null && variantCompareAt > 0
    ? variantCompareAt
    : baseCompareAt;
};

export const CartProvider = ({ children }) => {
  const { user } = useContext(UserContext);
  const [cartItems, setCartItems] = useState([]);
  // Starts empty (matches server-rendered HTML) and loads from localStorage
  // after mount — reading it synchronously here would mismatch the server's
  // render (no window) and trigger a hydration error on first paint.
  const [wishlistItems, setWishlistItems] = useState([]);
  const [wishlistHydrated, setWishlistHydrated] = useState(false);
  const [cartHydrated, setCartHydrated] = useState(false);
  const [isSidebarOpen, setSidebarOpen] = useState(false);
  const cartSyncTimer = useRef(null);
  const wishlistSyncTimer = useRef(null);
  // Prevents overwriting localStorage with an empty array when the batch API
  // fails to return products during the very first hydration after page load.
  const firstHydrationDone = useRef(false);

  const getId = useCallback((p) => p._id || p.id, []);

  // On mount: load slim items from localStorage, fetch fresh products, rebuild cart
  useEffect(() => {
    const slimItems = getStorageItem(CART_STORAGE_KEY, []);
    if (!slimItems || slimItems.length === 0) {
      setCartHydrated(true);
      return;
    }

    // Support old format (full product objects) by detecting the shape
    const hasFullProducts = slimItems.some(
      (item) => item.product && typeof item.product === "object",
    );
    if (hasFullProducts) {
      // Migrate old format: keep full objects but save slim format going forward
      const normalized = slimItems.map((item) => {
        if (item.cartKey) return item;
        const id = item.product?._id || item.product?.id || "unknown";
        return {
          ...item,
          selectedColor: item.selectedColor || null,
          selectedSize: item.selectedSize || null,
          selectedAttributes: item.selectedAttributes || null,
          selectedVariant: item.selectedVariant || null,
          cartKey: makeCartKey(
            id,
            item.selectedColor || null,
            item.selectedSize || null,
            item.selectedAttributes || null,
          ),
        };
      });
      setCartItems(normalized);
      setCartHydrated(true);
      return;
    }

    // New slim format: fetch fresh product data from batch endpoint
    const ids = [...new Set(slimItems.map((i) => i.productId).filter(Boolean))];
    const controller = new AbortController();
    fetch(`${API}/api/products/batch?ids=${ids.join(",")}`, {
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : { products: [] }))
      .then(({ products = [] }) => {
        const productMap = Object.fromEntries(products.map((p) => [p._id, p]));
        const hydrated = slimItems
          .map((slim) => {
            const product = productMap[slim.productId];
            if (!product) return null;
            const selectedVariant = slim.variantId
              ? (product.variants || []).find(
                  (v) => v._id === slim.variantId,
                ) || null
              : null;
            return {
              product,
              quantity: slim.quantity,
              selectedColor: slim.selectedColor,
              selectedSize: slim.selectedSize,
              selectedAttributes: slim.selectedAttributes || null,
              selectedVariant,
              cartKey:
                slim.cartKey ||
                makeCartKey(
                  slim.productId,
                  slim.selectedColor,
                  slim.selectedSize,
                  slim.selectedAttributes || null,
                ),
            };
          })
          .filter(Boolean);
        setCartItems(hydrated);
      })
      .catch(() => {})
      .finally(() => setCartHydrated(true));
    return () => controller.abort();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Save items to localStorage whenever cart changes (after initial hydration).
  // Guard: if this is the first fire after hydration and the cart is empty,
  // skip the write — it means the batch API returned nothing and we must NOT
  // destroy whatever slim items were already in localStorage.
  useEffect(() => {
    if (!cartHydrated) return;
    if (!firstHydrationDone.current) {
      firstHydrationDone.current = true;
      if (cartItems.length === 0) return; // batch API likely failed — keep existing storage
    }
    setStorageItem(CART_STORAGE_KEY, cartItems.map(toSlimItem));
  }, [cartItems, cartHydrated]);

  // Load wishlist from localStorage after mount (avoids SSR/client mismatch)
  useEffect(() => {
    const stored = getStorageItem(WISHLIST_STORAGE_KEY, []);
    const clean = Array.isArray(stored)
      ? stored.filter((id) => typeof id === "string" && id.length > 0)
      : [];
    setWishlistItems(clean);
    setWishlistHydrated(true);
  }, []);

  // Save wishlist to localStorage whenever it changes (skip until loaded,
  // so we don't clobber storage with [] before the load effect above runs)
  useEffect(() => {
    if (!wishlistHydrated) return;
    setStorageItem(WISHLIST_STORAGE_KEY, wishlistItems);
  }, [wishlistItems, wishlistHydrated]);

  const isAdminAccount = Boolean(
    user?.isAdmin ||
      user?.role === "admin" ||
      user?.role === "moderator" ||
      user?.role === "superadmin",
  );
  // Sync cart to server (debounced, only when logged in as a regular customer).
  // Send slim items — full product objects are reconstructed server-side.
  useEffect(() => {
    if (!user?._id || isAdminAccount) return;
    clearTimeout(cartSyncTimer.current);
    cartSyncTimer.current = setTimeout(() => {
      fetch(`${API}/api/user/cart`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ items: cartItems.map(toSlimItem) }),
      }).catch(() => {});
    }, 1500);
    return () => clearTimeout(cartSyncTimer.current);
  }, [cartItems, user?._id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync wishlist to server (debounced, only when logged in)
  useEffect(() => {
    if (!user?._id || isAdminAccount) return;
    clearTimeout(wishlistSyncTimer.current);
    wishlistSyncTimer.current = setTimeout(() => {
      fetch(`${API}/api/user/wishlist`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ items: wishlistItems }),
      }).catch(() => {});
    }, 1500);
    return () => clearTimeout(wishlistSyncTimer.current);
  }, [wishlistItems, user?._id]); // eslint-disable-line react-hooks/exhaustive-deps

  const addToCart = useCallback(
    (product, qty = 1, opts = {}) => {
      const {
        selectedColor = null,
        selectedSize = null,
        selectedAttributes = null,
        selectedVariant = null,
        silent = false,
      } = opts;
      const id = getId(product);
      const cartKey = makeCartKey(
        id,
        selectedColor,
        selectedSize,
        selectedAttributes,
      );
      setCartItems((prev) => {
        const existing = prev.find((i) => i.cartKey === cartKey);
        if (existing) {
          return prev.map((i) =>
            i.cartKey === cartKey ? { ...i, quantity: i.quantity + qty } : i,
          );
        }
        return [
          ...prev,
          {
            product,
            quantity: qty,
            selectedColor,
            selectedSize,
            selectedAttributes,
            selectedVariant,
            cartKey,
          },
        ];
      });

      if (typeof window !== "undefined") {
        const itemId = String(id || "");
        const itemName = product?.title || product?.name || "Product";
        const variantPrice = Number(selectedVariant?.price);
        const unitPrice =
          variantPrice > 0 ? variantPrice : Number(product?.price || 0);
        const value = unitPrice * qty;

        // Keep the GA4/GTM event name independent of the button's display text.
        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push({ ecommerce: null });
        window.dataLayer.push({
          event: "add_to_cart",
          ecommerce: {
            currency: "BDT",
            value,
            items: [
              {
                item_id: itemId,
                item_name: itemName,
                item_variant: [selectedColor, selectedSize]
                  .filter(Boolean)
                  .join(" / "),
                price: unitPrice,
                quantity: qty,
              },
            ],
          },
        });

        const metaData = {
          content_ids: [itemId],
          content_name: itemName,
          content_type: "product",
          contents: [{ id: itemId, quantity: qty, item_price: unitPrice }],
          value,
          currency: "BDT",
        };
        if (typeof window.fbq === "function") {
          window.fbq("track", "AddToCart", metaData);
        }
        if (typeof window.ttq?.track === "function") {
          window.ttq.track("AddToCart", {
            content_id: itemId,
            content_type: "product",
            content_name: itemName,
            quantity: qty,
            price: unitPrice,
            value,
            currency: "BDT",
          });
        }
      }

      if (!silent) {
        showActionToast({
          message:
            qty > 1 ? `${qty} items added to your cart` : "1 item added to your cart",
          icon: "cart",
          accent: "violet",
        });
      }
    },
    [getId],
  );

  const updateQty = useCallback((cartKey, qty) => {
    setCartItems((prev) =>
      prev
        .map((i) => (i.cartKey === cartKey ? { ...i, quantity: qty } : i))
        .filter((i) => i.quantity > 0),
    );
  }, []);

  const removeFromCart = useCallback((cartKey) => {
    setCartItems((prev) => prev.filter((i) => i.cartKey !== cartKey));
  }, []);

  const updateCartVariant = useCallback(
    (oldCartKey, newColor, newSize, newVariant, newQty = null, newAttrs = null) => {
      setCartItems((prev) => {
        const existing = prev.find((i) => i.cartKey === oldCartKey);
        if (!existing) return prev;
        const updatedQty = newQty ?? existing.quantity;
        const resolvedAttrs =
          typeof newAttrs !== "undefined" && newAttrs !== null
            ? newAttrs
            : existing.selectedAttributes || null;
        const newCartKey = makeCartKey(
          getId(existing.product),
          newColor,
          newSize,
          resolvedAttrs,
        );
        if (newCartKey === oldCartKey) {
          return prev.map((i) =>
            i.cartKey === oldCartKey
              ? {
                  ...i,
                  selectedColor: newColor,
                  selectedSize: newSize,
                  selectedAttributes: resolvedAttrs,
                  selectedVariant: newVariant,
                  quantity: updatedQty,
                }
              : i,
          );
        }
        const dup = prev.find((i) => i.cartKey === newCartKey);
        if (dup) {
          return prev
            .filter((i) => i.cartKey !== oldCartKey && i.cartKey !== newCartKey)
            .concat({ ...dup, quantity: dup.quantity + updatedQty });
        }
        return prev.map((i) =>
          i.cartKey === oldCartKey
            ? {
                ...i,
                selectedColor: newColor,
                selectedSize: newSize,
                selectedAttributes: resolvedAttrs,
                selectedVariant: newVariant,
                cartKey: newCartKey,
                quantity: updatedQty,
              }
            : i,
        );
      });
    },
    [getId],
  );

  const addToWishlist = useCallback(
    (product) => {
      const id = getId(product);
      if (typeof id !== "string" || !id) return;
      let added = false;
      setWishlistItems((prev) => {
        if (prev.includes(id)) return prev;
        added = true;
        return [...prev, id];
      });
      if (added) {
        showActionToast({
          message: "1 item added to your favorite wishlist",
          icon: "wishlist",
          accent: "rose",
        });
      }
    },
    [getId],
  );

  const removeFromWishlist = useCallback((productId) => {
    setWishlistItems((prev) => prev.filter((id) => id !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setCartItems([]);
  }, []);

  const clearWishlist = useCallback(() => {
    setWishlistItems([]);
  }, []);

  const getCartCount = useCallback(
    () => cartItems.reduce((sum, i) => sum + i.quantity, 0),
    [cartItems],
  );

  const getWishlistCount = useCallback(
    () => wishlistItems.length,
    [wishlistItems],
  );

  const toggleSidebar = useCallback(() => setSidebarOpen((v) => !v), []);

  // Snapshots the current cart server-side and returns a shareable URL —
  // resolved live (price/stock) when opened, not frozen at share time.
  const shareCart = useCallback(async () => {
    const items = cartItems.map((i) => ({
      productId: getId(i.product),
      quantity: i.quantity,
      color: i.selectedColor || null,
      size: i.selectedSize || null,
    }));
    const res = await fetch(`${API}/api/cart/share`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ items }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to share cart");
    return `${window.location.origin}/cart/shared/${data.token}`;
  }, [cartItems, getId]);

  return (
    <CartContext.Provider
      value={{
        cartItems,
        wishlistItems,
        isSidebarOpen,
        cartHydrated,
        addToCart,
        updateQty,
        removeFromCart,
        updateCartVariant,
        addToWishlist,
        removeFromWishlist,
        clearCart,
        clearWishlist,
        getCartCount,
        getWishlistCount,
        toggleSidebar,
        shareCart,
        isInitialized: cartHydrated,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
};

export default CartContext;
