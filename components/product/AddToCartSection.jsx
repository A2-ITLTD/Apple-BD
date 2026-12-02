"use client";

import React, { useState } from "react";
import QuantitySelector from "@/components/ui/QuantitySelector";
import WishlistButton from "@/components/product/WishlistButton";
import { useCart } from "@/components/context/CartContext";
import { startBuyNowCheckout } from "@/lib/buyNowCheckout";
import {
  resolveVariantPrice,
  resolveVariant,
  getVariantColors,
  getVariantSizes,
  resolveVariantByAttrs,
  resolvePriceForSelection,
  getMissingVariantSelections,
} from "@/components/cart/VariantEditModal";
import { FaBell, FaClock } from "react-icons/fa";
import { useRouter } from "next/navigation";
import { flyToCart } from "@/lib/flyToCart";

const STORAGE_KEY = (id) => `waitlist_joined_${id}`;

export default function AddToCartSection({
  product,
  selectedColor = null,
  selectedSize = null,
  selectedAttributes = null,
}) {
  const hasSelectedAttrs = !!(
    selectedAttributes && Object.keys(selectedAttributes).length
  );
  const [qty, setQty] = useState(1);
  const { addToCart } = useCart();
  const router = useRouter();
  const [notifyType, setNotifyType] = useState("email");
  const [notifyValue, setNotifyValue] = useState("");
  const [notifyLoading, setNotifyLoading] = useState(false);
  const [notifySuccess, setNotifySuccess] = useState(() => {
    // Initialise from localStorage so success state survives page reloads
    if (typeof window === "undefined") return false;
    return !!localStorage.getItem(STORAGE_KEY(product._id));
  });
  const [notifyError, setNotifyError] = useState("");
  const [variantError, setVariantError] = useState(false);

  const isPreorder = product.availability === "pre_order";

  const handleNotify = async (e) => {
    e.preventDefault();
    if (!notifyValue.trim()) {
      setNotifyError("Please enter a value.");
      return;
    }
    setNotifyLoading(true);
    setNotifyError("");
    try {
      const API = process.env.NEXT_PUBLIC_API_URL || "https://api.applebd.com";
      const body = {
        productId: product._id,
        productTitle: product.title || product.name,
      };
      if (notifyType === "email") body.email = notifyValue.trim();
      else body.phone = notifyValue.trim();
      const res = await fetch(`${API}/api/waitlist`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error();
      // Persist to localStorage so this product's success state survives reloads
      localStorage.setItem(STORAGE_KEY(product._id), "1");
      setNotifySuccess(true);
    } catch {
      setNotifyError("Something went wrong. Try again.");
    } finally {
      setNotifyLoading(false);
    }
  };

  // Check if product has variants (either through new variant structure or legacy colors/sizes)
  const allColors = getVariantColors(product);
  const allSizes = getVariantSizes(product);
  const hasVariants =
    allColors.length > 0 || allSizes.length > 0 || product.variants?.length > 0;

  const effectiveColor = selectedColor || null;
  const missingVariants = getMissingVariantSelections(product, {
    selectedColor: effectiveColor,
    selectedSize,
    selectedAttributes,
  });

  const requireVariant = () => {
    if (!missingVariants.length) return true;
    setVariantError(true);
    return false;
  };

  const effectivePrice = hasVariants
    ? resolvePriceForSelection(
        product,
        effectiveColor,
        selectedSize,
        selectedAttributes,
      )
    : product.price || 0;

  // Resolve the variant matching the full combined selection when generic
  // attributes are chosen, else fall back to the color/size match.
  const selectedVariant = hasVariants
    ? (hasSelectedAttrs
        ? resolveVariantByAttrs(product, {
            ...(effectiveColor ? { Color: effectiveColor } : {}),
            ...(selectedSize ? { Size: selectedSize } : {}),
            ...selectedAttributes,
          }) ||
          resolveVariantByAttrs(product, selectedAttributes) ||
          resolveVariant(product, effectiveColor, selectedSize)
        : resolveVariant(product, effectiveColor, selectedSize))
    : null;

  const variantRows = Array.isArray(product.variants) ? product.variants : [];
  const stockVariant = missingVariants.length === 0
    ? selectedVariant || (variantRows.length === 1 ? variantRows[0] : null)
    : null;
  const variantStock = stockVariant
    ? Math.max(0, Number(stockVariant.inventory) || 0)
    : variantRows.reduce((sum, variant) => sum + Math.max(0, Number(variant.inventory) || 0), 0);
  const availableStock = hasVariants ? variantStock : Math.max(0, Number(product.inventory) || 0);
  const tracksStock = product.trackInventory !== false && !product.allowOverselling;
  const isOutOfStock = !isPreorder && (
    hasVariants
      ? tracksStock
        ? (variantRows.length > 0 && variantRows.every((variant) => Math.max(0, Number(variant.inventory) || 0) <= 0)) || (!!stockVariant && availableStock <= 0)
        : product.availability === "out_of_stock"
      : product.availability === "out_of_stock" || (tracksStock && availableStock <= 0)
  );
  const maxQuantity = tracksStock && (stockVariant || !hasVariants) ? availableStock : undefined;
  const safeQuantity = maxQuantity ? Math.min(qty, maxQuantity) : qty;

  const flyProductImage = () => {
    const imgEl = document
      .getElementById("pdp-main-image")
      ?.querySelector("img");
    if (imgEl) flyToCart(imgEl);
  };

  const handleAdd = () => {
    if (!requireVariant()) return;
    flyProductImage();
    addToCart(product, safeQuantity, {
      selectedColor: effectiveColor,
      selectedSize: selectedSize || null,
      selectedAttributes: hasSelectedAttrs ? selectedAttributes : null,
      selectedVariant,
    });
  };

  const handleBuyNow = () => {
    if (!requireVariant()) return;
    startBuyNowCheckout(product, safeQuantity, {
      selectedColor: effectiveColor,
      selectedSize: selectedSize || null,
      selectedAttributes: hasSelectedAttrs ? selectedAttributes : null,
      selectedVariant,
    }, router);
  };

  return (
    <div className="flex flex-col gap-4">
      {variantError && missingVariants.length > 0 && (
        <p role="alert" className="text-sm font-medium text-red-600">
          Please choose a variant
        </p>
      )}
      {isPreorder ? (
        <>
          <div className="flex items-center gap-2 bg-[#E5F3FF] border border-gray-200 text-[#1D1D1F] px-4 py-2.5 rounded-xl text-sm font-medium w-fit">
            <FaClock className="w-3.5 h-3.5" />
            Pre-order now — ships as soon as stock arrives
          </div>
          <div className="flex items-center gap-4 flex-wrap">
            <WishlistButton product={product} />
            <QuantitySelector quantity={safeQuantity} onChange={setQty} max={maxQuantity} />
            <button
              onClick={handleAdd}
              className="bg-[#1D1D1F] text-white px-6 py-3 rounded-xl font-medium hover:bg-black transition shadow-sm"
            >
              Pre-order now
            </button>
            {qty > 1 && (
              <span className="text-sm text-gray-700">
                ৳{(effectivePrice * qty).toFixed(2)}
              </span>
            )}
          </div>
        </>
      ) : isOutOfStock ? (
        <>
          <div className="flex items-center gap-4 flex-wrap">
            <WishlistButton product={product} />
            <button
              disabled
              className="bg-gray-300 text-gray-500 px-6 py-3 rounded-lg font-medium cursor-not-allowed"
            >
              Out of Stock
            </button>
          </div>

          {/* Inline waitlist notification block */}
          <div className="rounded-2xl bg-[#E5F3FF] border border-gray-200 px-5 py-3 mt-1 max-w-sm">
            {notifySuccess ? (
              <div className="text-center py-2">
                <div className="text-3xl mb-2">🎉</div>
                <p className="font-semibold text-[#1D1D1F] font-georgia">
                  You&apos;re on the list!
                </p>
                <p className="text-sm text-[#6B7280] mt-1">
                  We&apos;ll notify you when it&apos;s back in stock.
                </p>
              </div>
            ) : (
              <>
                <p className="font-bold text-gray-800 text-base mb-0.5 font-georgia">
                  In stock very soon!
                </p>
                <p className="text-sm text-gray-500 mb-3">
                  Get notification in sec upon arrival
                </p>
                <div className="flex items-center gap-5 mb-3">
                  <label className="flex items-center gap-1.5 cursor-pointer text-sm font-medium text-gray-700">
                    <input
                      type="radio"
                      name="notifyType"
                      value="email"
                      checked={notifyType === "email"}
                      onChange={() => {
                        setNotifyType("email");
                        setNotifyValue("");
                      }}
                      className="accent-[#1D1D1F]"
                    />
                    Mail address
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer text-sm font-medium text-gray-700">
                    <input
                      type="radio"
                      name="notifyType"
                      value="phone"
                      checked={notifyType === "phone"}
                      onChange={() => {
                        setNotifyType("phone");
                        setNotifyValue("");
                      }}
                      className="accent-[#1D1D1F]"
                    />
                    Phone number
                  </label>
                </div>
                <form
                  onSubmit={handleNotify}
                  className="flex items-center gap-2"
                >
                  <input
                    type={notifyType === "email" ? "email" : "tel"}
                    value={notifyValue}
                    onChange={(e) => setNotifyValue(e.target.value)}
                    placeholder={
                      notifyType === "email"
                        ? "ex. example@mail.com"
                        : "+880 1XXX-XXXXXX"
                    }
                    className="flex-1 border-0 bg-white rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#1D1D1F]/30 shadow-sm"
                  />
                  <button
                    type="submit"
                    disabled={notifyLoading}
                    className="flex items-center gap-1.5 bg-[#1D1D1F] hover:bg-black text-white px-4 py-2.5 rounded-lg text-sm font-semibold transition disabled:opacity-60 whitespace-nowrap"
                  >
                    <FaBell className="w-3.5 h-3.5" /> Notify me
                  </button>
                </form>
                {notifyError && (
                  <p className="text-red-600 text-xs mt-2">{notifyError}</p>
                )}
              </>
            )}
          </div>
        </>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <WishlistButton product={product} />
            <QuantitySelector quantity={safeQuantity} onChange={setQty} max={maxQuantity} />
            <button
              onClick={handleAdd}
              className="flex-1 rounded-xl border border-gray-300 bg-white px-6 py-2 font-medium text-[#1D1D1F] transition hover:border-gray-400 hover:bg-gray-50 md:py-3 whitespace-nowrap"
            >
              Add to cart
            </button>
          </div>
          {qty > 1 && (
            <span className="text-sm text-gray-700">
              ৳{(effectivePrice * qty).toFixed(2)}
            </span>
          )}
          <button
            onClick={handleBuyNow}
            className="w-full rounded-xl bg-[#1D1D1F] py-2.5 font-semibold text-white shadow-sm transition-colors hover:bg-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D1D1F]/40 focus-visible:ring-offset-2 md:py-3"
          >
            Buy Now
          </button>
        </div>
      )}
    </div>
  );
}
