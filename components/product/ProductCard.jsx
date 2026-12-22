"use client";

import Image from "next/image";
import Link from "next/link";
import React from "react";
import { useRouter } from "next/navigation";
import {
  FaShoppingCart,
  FaHeart,
  FaBell,
  FaStar,
  FaBalanceScale,
} from "react-icons/fa";
import { useCart } from "@/components/context/CartContext";
import { startBuyNowCheckout } from "@/lib/buyNowCheckout";
import { useUser } from "@/components/context/UserContext";
import AuthModal from "@/components/auth/AuthModal";
import WaitlistModal from "@/components/cart/WaitlistModal";
import {
  getVariantColors,
  getColorImageMap,
  resolveVariant,
  promptForVariant,
} from "@/components/cart/VariantEditModal";
import { getDisplayPrice } from "@/lib/pricing";
import { useCompare } from "@/components/context/CompareContext";
import { useLanguage } from "@/components/context/LanguageContext";
import Skeleton from "@/components/ui/Skeleton";
import { flyToCart } from "@/lib/flyToCart";

export default function ProductCard({
  product,
  imageWidth = 400,
  imageHeight = 250,
  imageQuality = 80,
  showActionsOnHover = true,
  showDiscount = true,
  maxTags = 2,
  loading = false,
  imageFit = "contain",
}) {
  const router = useRouter();
  const { addToCart, addToWishlist } = useCart();
  const { user } = useUser();
  const { addToCompare, removeFromCompare, isInCompare } = useCompare();
  const { t } = useLanguage();
  const [currentImageIndex, setCurrentImageIndex] = React.useState(0);
  // Holds the selected color *name* (e.g. "White") so it can be carried into the
  // cart on Add-to-Cart / Buy-Now, matching what the product detail page sends.
  const [selectedColor, setSelectedColor] = React.useState(null);
  const [hovered, setHovered] = React.useState(false);
  const [showAuthModal, setShowAuthModal] = React.useState(false);
  const [pendingWishlist, setPendingWishlist] = React.useState(null);
  const [waitlistProduct, setWaitlistProduct] = React.useState(null);
  const imageRef = React.useRef(null);

  React.useEffect(() => {
    if (user && pendingWishlist) {
      addToWishlist(pendingWishlist);
      setPendingWishlist(null);
    }
  }, [user, pendingWishlist, addToWishlist]);

  if (loading || !product) {
    // simple skeleton card placeholder
    return (
      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden flex flex-col h-full">
        <Skeleton className="w-full h-[200px]" />
        <div className="p-3 flex flex-col grow">
          <Skeleton className="h-4 mb-2 w-3/4" />
          <Skeleton className="h-4 mb-2 w-full" />
          <Skeleton className="h-6 w-1/2 mt-auto" />
        </div>
      </div>
    );
  }
  const {
    price,
    compareAtPrice: compareAt,
    discountPct: resolvedDiscount,
  } = getDisplayPrice(product);
  const discountPct = showDiscount ? resolvedDiscount : null;
  const averageRating = Number(product.averageRating) || 0;
  const reviewCount = Number(product.reviewCount) || 0;
  const hasReviews = reviewCount > 0 && averageRating > 0;

  // badge config — priority order determines which show first
  const BADGE_PRIORITY = [
    "pre_order",
    "free_shipping",
    "flash_sale",
    "hot",
    "best_seller",
    "new_arrival",
    "trending",
    "limited",
    "popular_pics",
    "deals_of_the_day",
    "featured",
    "clearance",
    "coupon",
  ];
  // Premium monochrome badge system — two tiers only, no rainbow fills:
  //  • SOLID  = high-emphasis status (solid #1D1D1F pill, white text)
  //  • CHIP   = informational (frosted white chip, dark text, hairline ring)
  const SOLID = "bg-[#1D1D1F] text-white shadow-sm";
  const CHIP =
    "bg-white/85 text-[#1D1D1F] ring-1 ring-black/10 backdrop-blur-sm shadow-sm";
  const BADGE_MAP = {
    pre_order: { label: "Pre-Order", cls: CHIP },
    best_seller: { label: "Best Seller", cls: SOLID },
    hot: { label: "Hot", cls: SOLID },
    new_arrival: { label: "New", cls: CHIP },
    trending: { label: "Trending", cls: SOLID },
    limited: { label: "Limited", cls: CHIP },
    popular_pics: { label: "Popular", cls: CHIP },
    deals_of_the_day: { label: "Deal", cls: SOLID },
    free_shipping: { label: "Free Ship", cls: CHIP },
    flash_sale: { label: "Flash Sale", cls: SOLID },
    featured: { label: "Featured", cls: SOLID },
    clearance: { label: "Clearance", cls: CHIP },
    coupon: { label: "Coupon", cls: CHIP },
  };

  // collect active flag-based pseudo-badges
  const flagBadges = [
    product.availability === "pre_order" && "pre_order",
    product.freeShipping && "free_shipping",
    product.flashSale && "flash_sale",
    product.featured && "featured",
    product.clearance && "clearance",
    product.coupon && "coupon",
  ].filter(Boolean);

  // priority-sorted standard badges + flag badges
  const prioritySorted = BADGE_PRIORITY.filter(
    (b) => (product.badges || []).includes(b) || flagBadges.includes(b),
  );
  // append any custom badges not in BADGE_PRIORITY
  const customBadges = (product.badges || []).filter(
    (b) => !BADGE_PRIORITY.includes(b),
  );
  const visibleTags = [...prioritySorted, ...customBadges].slice(0, maxTags);

  // handle image navigation
  const images =
    product.images && product.images.length
      ? product.images.map((i) => i.url)
      : ["/assets/placeholder.svg"];

  const currentImage = () => {
    // When a color is selected, lock the image to that color's mapped image —
    // don't swap to the next image on hover. Hover-swap only applies when no
    // color is selected.
    if (!selectedColor && hovered && images[currentImageIndex + 1]) {
      return images[currentImageIndex + 1];
    }
    return images[currentImageIndex];
  };
  const image = encodeURI(currentImage());
  // Always fly the resting/main image to the cart — never the hover-preview image
  const mainImage = encodeURI(images[currentImageIndex]);
  const imageFitClass =
    imageFit === "cover-mobile-tablet"
      ? "object-cover lg:object-contain"
      : imageFit === "contain"
        ? "object-contain"
        : "object-cover";

  const id = product._id || product.id;
  const cardVariants = Array.isArray(product.variants) ? product.variants : [];
  const cardTracksStock = product.trackInventory !== false && !product.allowOverselling;
  const isOutOfStock = product.availability !== "pre_order" && (
    cardVariants.length
      ? cardTracksStock
        ? cardVariants.every((variant) => Math.max(0, Number(variant.inventory) || 0) <= 0)
        : product.availability === "out_of_stock"
      : product.availability === "out_of_stock" || (cardTracksStock && Number(product.inventory) <= 0)
  );
  const href = `/product/${id}/`;

  // When the product has color variants but the shopper adds to cart without
  // picking one, default to the first color (matching the swatch order). If the
  // product has no colors at all, leave the selection empty as before.
  const resolveAddSelection = () => {
    const color = selectedColor;
    return {
      selectedColor: color,
      selectedVariant: color ? resolveVariant(product, color, null) : null,
    };
  };
  const ensureCardVariantSelected = () => {
    return !promptForVariant(product, router, resolveAddSelection());
  };

  return (
    <>
      <div
        className="relative isolate bg-white border border-gray-200 ring-1 ring-black/[0.02] rounded-2xl shadow-premium group hover:shadow-premium-hover hover:-translate-y-1 hover:border-gray-300 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] flex flex-col cursor-pointer h-full overflow-hidden"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        {/* Stretched link — full-card click target. Buttons below sit above it
            (higher z-index) so they stay clickable without being nested in <a>. */}
        <Link
          href={href}
          prefetch={false}
          aria-label={product.title || product.slug}
          className="absolute inset-0 z-[1]"
        >
          <span className="sr-only">{product.title || product.slug}</span>
        </Link>
        <div
          className="relative rounded-t-2xl overflow-hidden border-b border-gray-100 bg-linear-to-b from-white to-[#F5F5F7]"
          style={{ height: imageHeight }}
        >
          <div className="absolute inset-0  flex items-center justify-center overflow-hidden">
            <Image
              ref={imageRef}
              src={image}
              alt={product.title || product.slug}
              width={imageWidth}
              height={imageHeight}
              quality={imageQuality}
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 25vw, 20vw"
              loading="lazy"
              decoding="async"
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = "/assets/placeholder.svg";
              }}
              // translateZ(0) + backface-hidden keep the raster crisp during the
              // hover zoom (GPU compositing avoids the soft/blurry sub-pixel
              // interpolation you get scaling an <img> on the CPU).
              style={{ transform: "translateZ(0)", backfaceVisibility: "hidden" }}
              className={`w-full h-full ${imageFitClass} will-change-transform group-hover:scale-[1.04] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer`}
            />
          </div>

          {/* Image indicators - only show if more than 1 image */}
          {images.length > 1 && (
            <div className="absolute bottom-2 left-1/2 transform -translate-x-1/2 flex gap-1.5 z-10">
              {images.map((_, idx) => (
                <button
                  key={idx}
                  onClick={(e) => {
                    e.stopPropagation();
                    setCurrentImageIndex(idx);
                  }}
                  className={`h-1.5 rounded-full transition-all duration-200 ${
                    idx === currentImageIndex
                      ? "bg-[#1D1D1F] w-4"
                      : "bg-gray-300 w-1.5 hover:bg-[#1D1D1F]"
                  }`}
                  aria-label={`View image ${idx + 1}`}
                />
              ))}
            </div>
          )}

          {/* Diagonal Limited Offer corner ribbon */}
          {product.activeOffer && product.activeOffer.showOfferBadge !== false && (
            <div className="pointer-events-none absolute -right-9 top-[18px] z-10 w-32 rotate-45 bg-orange-500 py-[3px] text-center text-[7.5px] font-bold uppercase tracking-wider text-white shadow-sm group-hover:opacity-0 transition-opacity duration-200">
              Limited Offer
            </div>
          )}

          {/* Unified badge stack — hidden on hover to show action buttons */}
          <div className="absolute top-0 left-0 max-w-[78%] p-1.5 pointer-events-none group-hover:opacity-0 transition-opacity duration-200">
            <div className="flex flex-col items-start gap-1">
              {discountPct && (
                <span className="inline-flex min-h-5 items-center rounded-full bg-[#1D1D1F]/90 px-2 text-[9px] font-bold leading-none text-white shadow-sm ring-1 ring-white/10 backdrop-blur-sm">
                  -{discountPct}%
                </span>
              )}
              {visibleTags.map((b) => {
                const badge = BADGE_MAP[b] || {
                  label: b
                    .replace(/_/g, " ")
                    .replace(/\b\w/g, (c) => c.toUpperCase()),
                  cls: SOLID,
                };
                return (
                  <span
                    key={b}
                    className={`inline-flex min-h-5 items-center rounded-full px-2 text-[9px] font-semibold leading-none tracking-wide ${badge.cls}`}
                  >
                    {badge.label}
                  </span>
                );
              })}
            </div>
          </div>

          <div
            className={`absolute top-2 right-2 z-30 flex flex-col items-center gap-2.5 transition-opacity duration-300 pointer-events-none ${showActionsOnHover ? "opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100" : "opacity-100"}`}
          >
            <button
              onClick={(e) => {
                e.stopPropagation();
                if (!user) {
                  setPendingWishlist(product);
                  setShowAuthModal(true);
                } else {
                  addToWishlist(product);
                }
              }}
              className="pointer-events-auto w-11 h-11 bg-white/95 backdrop-blur-sm ring-1 ring-black/5 rounded-full flex items-center justify-center shadow-md hover:bg-[#1D1D1F] hover:text-white hover:scale-105 transition-all"
              title="Add to wishlist"
            >
              <FaHeart className="w-4 h-4" />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                if (isInCompare(product._id)) removeFromCompare(product._id);
                else addToCompare(product);
              }}
              className={`pointer-events-auto w-11 h-11 rounded-full flex items-center justify-center shadow-md ring-1 ring-black/5 backdrop-blur-sm hover:scale-105 transition-all ${
                isInCompare(product._id)
                  ? "bg-[#1D1D1F] text-white"
                  : "bg-white/95 hover:bg-[#1D1D1F] hover:text-white"
              }`}
              title={
                isInCompare(product._id)
                  ? "Remove from compare"
                  : "Compare Product"
              }
            >
              <FaBalanceScale className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-3 sm:p-4 flex flex-col grow">
          <h3
            title={product.title || product.slug}
            className="min-h-[2.5em] line-clamp-2 text-[13px] sm:text-sm font-semibold text-[#1F2937] leading-snug"
          >
            {product.title || product.slug}
          </h3>
          {hasReviews && (
            <div
              className="mt-1 flex items-center gap-1 text-xs text-[#6B7280]"
              aria-label={`${averageRating.toFixed(1)} out of 5, ${reviewCount} ${t("product.reviews")}`}
            >
              <FaStar className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden="true" />
              <span className="font-semibold text-[#1F2937]">
                {Math.min(5, averageRating).toFixed(1)}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {reviewCount} {t("product.reviews")}
              </span>
            </div>
          )}
          {product.description && (
            <p className="text-xs text-[#6B7280] mb-1 line-clamp-1">
              {product.description}
            </p>
          )}

          {/* Price and desktop color options share one compact row. */}
          <div className="flex min-w-0 items-center justify-between gap-1.5">
            <div className="flex min-w-0 items-baseline gap-1.5">
              <span className="whitespace-nowrap text-base font-bold tracking-tight text-[#1D1D1F] sm:text-lg">
                ৳{price?.toLocaleString()}
              </span>
              {compareAt && compareAt > price && (
                <span className="whitespace-nowrap text-[11px] xl:text-xs text-gray-400 line-through">
                  ৳{compareAt?.toLocaleString()}
                </span>
              )}
            </div>
            {(() => {
              const variantColors = getVariantColors(product);
              if (variantColors.length === 0) return null;
              const colorImageMap = getColorImageMap(product);
              return (
                <div className="relative z-[2] ml-auto hidden shrink-0 items-center gap-0.5 lg:flex">
                  {variantColors.slice(0, 2).map((c, i) => {
                    const hex = c.hex?.trim()
                      ? c.hex.startsWith("#")
                        ? c.hex
                        : `#${c.hex}`
                      : "#cccccc";
                    const key = c.name?.trim()?.toLowerCase();
                    const mappedUrl = key ? colorImageMap[key] : null;
                    const isSelected =
                      selectedColor?.trim()?.toLowerCase() === key;
                    return (
                      <button
                        key={i}
                        type="button"
                        title={c.name}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (isSelected) {
                            setSelectedColor(null);
                            setCurrentImageIndex(0);
                            return;
                          }
                          setSelectedColor(c.name);
                          if (mappedUrl) {
                            const idx = images.findIndex(
                              (img) => img === mappedUrl,
                            );
                            if (idx >= 0) setCurrentImageIndex(idx);
                          }
                        }}
                        className={`pointer-events-auto flex h-4 w-4 xl:h-5 xl:w-5 shrink-0 items-center justify-center rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D1D1F]/50 focus-visible:ring-offset-1 ${
                          isSelected
                            ? "ring-2 ring-[#1D1D1F] ring-offset-1"
                            : "hover:bg-gray-100"
                        }`}
                        aria-label={`Show ${c.name}`}
                        aria-pressed={isSelected}
                      >
                        <span
                          className="h-3 w-3 xl:h-3.5 xl:w-3.5 rounded-full border border-black/10 shadow-sm"
                          style={{ backgroundColor: hex }}
                        />
                      </button>
                    );
                  })}
                  {variantColors.length > 3 && (
                    <span className="px-1 text-[10px] leading-4 text-gray-500">
                      +{variantColors.length - 3}
                    </span>
                  )}
                </div>
              );
            })()}
          </div>
          {product.freeShipping && (
            <div className="flex items-center gap-2">
              <p className="text-[11px] font-semibold text-[#1D1D1F]">
                {t("home.free_shipping")}
              </p>
            </div>
          )}

          {isOutOfStock ? (
            <div className="relative z-2 mt-auto pt-2 flex gap-1.5">
              <button
                disabled
                className="inline-flex min-h-11 items-center bg-gray-100 text-gray-500 py-2 px-3 rounded-full text-[10px] font-medium cursor-not-allowed whitespace-nowrap"
              >
                {t("home.out_of_stock")}
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setWaitlistProduct(product);
                }}
                className="flex-1 flex items-center justify-center min-h-11 border border-gray-300 text-[#1D1D1F] gap-0.5 py-2 rounded-full text-[8px] md:text-[8px] font-semibold hover:bg-[#E5F3FF] hover:border-gray-400 transition"
              >
                <FaBell className="w-2 h-2 hidden md:block -mr-0.5" /> Join
                Waitlist
              </button>
            </div>
          ) : (
            <div className="relative z-2 mt-auto pt-2 flex gap-1.5">
              {/* Buy Now — light gray, straight to checkout */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  if (!ensureCardVariantSelected()) return;
                  startBuyNowCheckout(product, 1, resolveAddSelection(), router);
                }}
                className="flex-1 inline-flex items-center justify-center min-h-11 bg-white border border-gray-300 text-[#1D1D1F] py-1.5 sm:py-2 rounded-full text-[11px] sm:text-xs font-semibold hover:bg-gray-50 hover:border-gray-400 active:scale-[0.98] transition-all cursor-pointer"
              >
                {t("product.buy_now")}
              </button>
              {/* Add cart — icon-only black button */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  if (!ensureCardVariantSelected()) return;
                  flyToCart(imageRef.current, mainImage);
                  addToCart(product, 1, resolveAddSelection());
                }}
                className="shrink-0 flex h-11 w-11 items-center justify-center bg-[#1D1D1F] text-white rounded-full hover:bg-black active:scale-95 shadow-sm transition-all cursor-pointer"
                title={t("home.add_to_cart")}
                aria-label={t("home.add_to_cart")}
              >
                <FaShoppingCart className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
      <AuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
      />
      {waitlistProduct && (
        <WaitlistModal
          product={waitlistProduct}
          onClose={() => setWaitlistProduct(null)}
        />
      )}
    </>
  );
}
