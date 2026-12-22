"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import OrderTrackingTimeline from "@/components/order/OrderTrackingTimeline";
import { variantLabel } from "@/lib/variantLabel";
import OrderItemVariantEditor from "@/components/order/OrderItemVariantEditor";
import { normalizePhoneDigits } from "@/lib/normalizePhone";
import BookWithCourierModal from "@/components/dashboard/Order/BookWithCourierModal";
import { formatOrderId } from "@/lib/orderId";

const API = process.env.NEXT_PUBLIC_API_URL || "https://api.applebd.com";

const STATUS_STYLE = {
  pending: "bg-yellow-100 text-yellow-700",
  accepted: "bg-emerald-100 text-emerald-700",
  picked: "bg-orange-100 text-orange-700",
  approved: "bg-blue-100 text-blue-700",
  rejected: "bg-red-100 text-red-700",
  confirmed: "bg-blue-100 text-blue-700",
  processing: "bg-gray-100 text-[#1D1D1F]",
  shipped: "bg-purple-100 text-purple-700",
  delivered: "bg-green-100 text-green-700",
  returned: "bg-teal-100 text-teal-700",
  cancelled: "bg-gray-100 text-gray-600",
  failed: "bg-red-100 text-red-600",
};

const PAYMENT_STYLE = {
  unpaid: "bg-red-100 text-red-700",
  cod: "bg-orange-100 text-orange-700",
  paid: "bg-green-100 text-green-700",
  failed: "bg-red-100 text-red-600",
  cancelled: "bg-gray-100 text-gray-600",
};

function fmt(date) {
  return new Date(date).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function productHrefForOrderItem(item) {
  const id = item?.productId ? String(item.productId) : "";
  return id ? `/product/${encodeURIComponent(id)}/` : null;
}

// "23 August, 10:56 am by tahsin" — how the dashboard shows who last edited
// an order and when.
function fmtEditedBy(entry) {
  if (!entry?.at) return "";
  const d = new Date(entry.at);
  const date = d.toLocaleString("en-GB", { day: "numeric", month: "long" });
  const time = d
    .toLocaleString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    })
    .toLowerCase();
  return `${date}, ${time} by ${entry.name || "admin"}`;
}

function describeDevice(ua) {
  if (!ua) return "Unknown";
  let os = "Unknown OS";
  if (/windows/i.test(ua)) os = "Windows";
  else if (/iphone|ipad|ipod/i.test(ua)) os = "iOS";
  else if (/android/i.test(ua)) os = "Android";
  else if (/macintosh|mac os/i.test(ua)) os = "Mac";
  else if (/linux/i.test(ua)) os = "Linux";

  let browser = "Unknown Browser";
  if (/edg\//i.test(ua)) browser = "Edge";
  else if (/opr\/|opera/i.test(ua)) browser = "Opera";
  else if (/chrome\//i.test(ua)) browser = "Chrome";
  else if (/firefox\//i.test(ua)) browser = "Firefox";
  else if (/safari\//i.test(ua)) browser = "Safari";

  return `${browser} on ${os}`;
}

export default function OrderDetails({ orderId }) {
  const router = useRouter();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [customerEditing, setCustomerEditing] = useState(false);
  const [linkCourierOpen, setLinkCourierOpen] = useState(false);
  const [linkCourierForm, setLinkCourierForm] = useState({
    courier: "pathao",
    trackingId: "",
  });
  const [customerForm, setCustomerForm] = useState({
    name: "",
    phone: "",
    secondaryPhone: "",
    email: "",
    city: "",
    zone: "",
    area: "",
    address: "",
    note: "",
  });
  const [editItems, setEditItems] = useState([]);
  // productId → product (with variants), for the per-line variant editor.
  const [productVariantsMap, setProductVariantsMap] = useState({});
  const [editShipping, setEditShipping] = useState(0);
  const [editDiscount, setEditDiscount] = useState(0);
  const [editSubtotal, setEditSubtotal] = useState(0);
  const [shippingEdit, setShippingEdit] = useState(false);
  const [discountEdit, setDiscountEdit] = useState(false);
  const [subtotalEdit, setSubtotalEdit] = useState(false);
  const [statusModal, setStatusModal] = useState({
    open: false,
    status: "pending",
    reason: "",
    submitting: false,
  });
  const [bookModalOpen, setBookModalOpen] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  // Add-product search (append a new line item to the order)
  const [productSearch, setProductSearch] = useState("");
  const [productResults, setProductResults] = useState([]);
  const [productSearching, setProductSearching] = useState(false);
  const searchTimerRef = useRef(null);

  const loadOrder = useCallback(() => {
    setLoading(true);
    fetch(`${API}/api/admin/orders/${orderId}`, { credentials: "include" })
      .then((r) => r.json())
      .then((d) => {
        setOrder(d);
        const billing = d?.billingDetails || {};
        setCustomerForm({
          name: billing.name || "",
          phone: billing.phone || "",
          secondaryPhone: billing.secondaryPhone || "",
          email: billing.email || d?.userEmail || "",
          city: billing.city || "",
          zone: billing.zone || "",
          area: billing.area || "",
          address: billing.address || "",
          note: billing.note || "",
        });
        setEditItems((d?.items || []).map((item) => ({ ...item })));
        setEditShipping(d?.shipping || 0);
        setEditDiscount(d?.discount || 0);
        setEditSubtotal(d?.subtotal || 0);
        setStatusModal((prev) => ({ ...prev, status: d?.status || "pending" }));
      })
      .catch(() => setOrder(null))
      .finally(() => setLoading(false));
  }, [orderId]);

  useEffect(() => {
    if (orderId) loadOrder();
  }, [orderId, loadOrder]);

  // Send a line-items patch to the backend and sync local edit state from the
  // saved order. `payload` may carry items/shipping/discount/subtotal — the
  // backend recalculates the total accordingly.
  const patchOrderAmounts = async (payload) => {
    setSaving(true);
    try {
      const r = await fetch(`${API}/api/admin/orders/${orderId}/line-items`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await r.json();
      if (r.ok) {
        setOrder(data);
        setEditItems((data.items || []).map((item) => ({ ...item })));
        setEditShipping(data.shipping || 0);
        setEditDiscount(data.discount || 0);
        setEditSubtotal(data.subtotal || 0);
      } else {
        alert(data.error || "Could not save order.");
      }
    } finally {
      setSaving(false);
    }
  };

  const saveLineItems = (items, shipping, discount) =>
    patchOrderAmounts({ items, shipping, discount });

  const saveSubtotal = () => {
    // No `items` in the payload → backend applies the subtotal override and
    // recomputes the total from subtotal + shipping − discount.
    patchOrderAmounts({
      subtotal: editSubtotal,
      shipping: editShipping,
      discount: editDiscount,
    });
    setSubtotalEdit(false);
  };

  const updateItemQty = (index, qty) => {
    const next = editItems.map((item, i) =>
      i === index ? { ...item, quantity: Math.max(1, Number(qty) || 1) } : item,
    );
    setEditItems(next);
    saveLineItems(next, editShipping, editDiscount);
  };

  // Change a line's variant (color / size / generic groups); re-prices the line
  // from the resolved variant and persists.
  const updateItemVariant = (index, { color, size, attributes, price }) => {
    const next = editItems.map((item, i) =>
      i === index
        ? {
            ...item,
            color,
            size,
            attributes,
            ...(price != null ? { price } : {}),
          }
        : item,
    );
    setEditItems(next);
    saveLineItems(next, editShipping, editDiscount);
  };

  const removeItem = (index) => {
    const next = editItems.filter((_, i) => i !== index);
    setEditItems(next);
    // An order can't be saved empty, so removing the last product only clears
    // it locally — add a replacement product to persist the swap.
    if (next.length === 0) return;
    saveLineItems(next, editShipping, editDiscount);
  };

  // Live product search — same suggest endpoint the Create Order modal uses.
  const runProductSearch = useCallback(async (q) => {
    if (!q.trim()) {
      setProductResults([]);
      return;
    }
    setProductSearching(true);
    try {
      const r = await fetch(
        `${API}/api/products?q=${encodeURIComponent(q)}&suggest=1&limit=8`,
        { credentials: "include" },
      );
      const body = await r.json();
      setProductResults(body.items || []);
    } catch {
      setProductResults([]);
    } finally {
      setProductSearching(false);
    }
  }, []);

  useEffect(() => {
    clearTimeout(searchTimerRef.current);
    searchTimerRef.current = setTimeout(
      () => runProductSearch(productSearch),
      300,
    );
    return () => clearTimeout(searchTimerRef.current);
  }, [productSearch, runProductSearch]);

  // Load variants for the products in the order so each line can offer a
  // color / size / generic-group editor. Fetches only IDs not already cached.
  useEffect(() => {
    const ids = [
      ...new Set(editItems.map((it) => it.productId).filter(Boolean)),
    ].filter((id) => !productVariantsMap[String(id)]);
    if (!ids.length) return;
    let alive = true;
    fetch(`${API}/api/products/batch?ids=${ids.join(",")}`, {
      credentials: "include",
    })
      .then((r) => (r.ok ? r.json() : { products: [] }))
      .then(({ products = [] }) => {
        if (!alive) return;
        setProductVariantsMap((prev) => {
          const next = { ...prev };
          products.forEach((p) => {
            next[String(p._id)] = p;
          });
          return next;
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [editItems]); // eslint-disable-line react-hooks/exhaustive-deps

  // Append the chosen product as a new line item and persist immediately.
  const addProduct = (p) => {
    const next = [
      ...editItems,
      {
        productId: String(p._id),
        title: p.title || "Product",
        image: p.images?.[0]?.url || null,
        price: Number(p.price) || 0,
        quantity: 1,
      },
    ];
    setEditItems(next);
    setProductSearch("");
    setProductResults([]);
    saveLineItems(next, editShipping, editDiscount);
  };

  const saveShipping = () => {
    saveLineItems(editItems, editShipping, editDiscount);
    setShippingEdit(false);
  };

  const saveDiscount = () => {
    saveLineItems(editItems, editShipping, editDiscount);
    setDiscountEdit(false);
  };

  const saveLinkedCourier = async () => {
    const trackingId = linkCourierForm.trackingId.trim();
    if (!trackingId) return alert("Enter a Consignment / Tracking ID.");
    setSaving(true);
    try {
      const r = await fetch(`${API}/api/admin/orders/${orderId}/link-courier`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courier: linkCourierForm.courier,
          trackingId,
        }),
      });
      const data = await r.json();
      if (r.ok) {
        setOrder(data);
        setLinkCourierOpen(false);
      } else {
        alert(data.error || "Could not link tracking ID.");
      }
    } finally {
      setSaving(false);
    }
  };

  const saveCustomerDetails = async () => {
    if (!customerForm.name.trim() || !customerForm.phone.trim()) {
      return alert("Customer name and phone are required.");
    }
    setSaving(true);
    try {
      const r = await fetch(`${API}/api/admin/orders/${orderId}/customer`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...customerForm, syncUser: true }),
      });
      const data = await r.json();
      if (r.ok) {
        setOrder(data);
        const b = data?.billingDetails || {};
        setCustomerForm({
          name: b.name || "",
          phone: b.phone || "",
          secondaryPhone: b.secondaryPhone || "",
          email: b.email || data?.userEmail || "",
          city: b.city || "",
          zone: b.zone || "",
          area: b.area || "",
          address: b.address || "",
          note: b.note || "",
        });
        setCustomerEditing(false);
      } else {
        alert(data.error || "Could not update customer info.");
      }
    } finally {
      setSaving(false);
    }
  };

  const markAsPaid = async () => {
    setSaving(true);
    try {
      const r = await fetch(
        `${API}/api/admin/orders/${orderId}/payment-status`,
        {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ paymentStatus: "paid" }),
        },
      );
      const data = await r.json();
      if (r.ok) setOrder(data);
      else alert(data.error || "Could not update payment.");
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async () => {
    // Reason is optional — a status change no longer requires a note.
    setStatusModal((prev) => ({ ...prev, submitting: true }));
    try {
      const r = await fetch(`${API}/api/admin/orders/${orderId}/status`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: statusModal.status,
          reason: statusModal.reason.trim(),
        }),
      });
      const updated = await r.json();
      if (r.ok) {
        setOrder(updated);
        setStatusModal({
          open: false,
          status: updated.status,
          reason: "",
          submitting: false,
        });
      } else {
        alert(updated.error || "Could not update status.");
      }
    } finally {
      setStatusModal((prev) => ({ ...prev, submitting: false }));
    }
  };

  const handleBooked = (updated) => {
    setOrder(updated);
    setBookModalOpen(false);
    router.push(`/dashboard/shipment-tracking?order=${updated._id}`);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-gray-400">
        <svg
          className="animate-spin h-4 w-4 text-gray-400"
          viewBox="0 0 24 24"
          fill="none"
        >
          <circle
            className="opacity-20"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-80"
            fill="currentColor"
            d="M4 12a8 8 0 018-8v8H4z"
          />
        </svg>
        Loading order…
      </div>
    );
  }
  if (!order) {
    return (
      <div className="text-center py-16 text-red-500">Order not found.</div>
    );
  }

  // COD / pending orders are unpaid until the payment is actually recorded, so
  // they must show Paid = 0, Due = total. Only an explicit paidAmount or a
  // "paid" status (e.g. after Mark as Paid) counts as paid.
  const paidAmount =
    order.paidAmount ?? (order.paymentStatus === "paid" ? order.total : 0);
  const dueAmount = Math.max(0, (order.total || 0) - (paidAmount || 0));
  const billing = order.billingDetails || {};
  const address = [billing.address, billing.area, billing.zone, billing.city]
    .filter(Boolean)
    .join(", ");
  const itemCount = order.items?.length || 0;
  const courierName = order.shipment?.courier || order.courierName || "N/A";

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/dashboard/orders"
            className="text-sm text-gray-500 hover:text-gray-800 inline-flex items-center gap-1"
          >
            ← Back
          </Link>
          <div className="flex flex-wrap items-center gap-2 mt-2">
            <h1 className="text-2xl font-bold tracking-tight text-[#1F2937] work-sans">
              {formatOrderId(order)}
            </h1>
            <span className="text-xs font-medium px-2 py-1 rounded-full bg-gray-100 text-[#1D1D1F]">
              Online Store
            </span>
            <span
              className={`text-xs font-medium px-2 py-1 rounded-full capitalize ${PAYMENT_STYLE[order.paymentStatus] || ""}`}
            >
              {order.paymentStatus === "unpaid" ? "Due" : order.paymentStatus}
            </span>
            <button
              type="button"
              onClick={() =>
                setStatusModal((prev) => ({
                  ...prev,
                  open: true,
                  status: order.status,
                }))
              }
              className={`text-xs font-medium px-2 py-1 rounded-full capitalize hover:opacity-80 ${STATUS_STYLE[order.status] || ""}`}
            >
              {order.status}
            </button>
          </div>
          <p className="text-sm text-gray-500 mt-2">
            {fmt(order.createdAt)} · {itemCount} Item
            {itemCount !== 1 ? "s" : ""} · Courier:{" "}
            <span className="capitalize">{courierName}</span>
          </p>
          <p className="text-sm text-gray-500 mt-1">
            Device: {describeDevice(order.userAgent)} · IP Address:{" "}
            {order.clientIp || "Unknown"}
          </p>
          {order.editedBy?.length > 0 && (
            <p className="text-sm text-gray-500 mt-1">
              Edited{" "}
              <span className="text-gray-700 font-medium">
                {fmtEditedBy(order.editedBy[order.editedBy.length - 1])}
              </span>
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/dashboard/orders/${orderId}/invoice`}
            className="px-3 py-2 text-sm font-medium rounded-xl border border-gray-200 text-gray-700 hover:bg-gray-50 transition-colors"
          >
            Print
          </Link>
          <div className="relative">
            <button
              type="button"
              onClick={() => setActionsOpen((v) => !v)}
              className="px-3 py-2 text-sm font-medium rounded-xl border border-gray-200 text-gray-700 hover:bg-gray-50 transition-colors"
            >
              More Action ▾
            </button>
            {actionsOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setActionsOpen(false)}
                />
                <div className="absolute right-0 top-full mt-1 z-20 bg-white border border-gray-200 rounded-xl shadow-lg py-1 text-sm min-w-[10rem]">
                  <Link
                    href={`/dashboard/orders/${orderId}/slip`}
                    className="block px-3 py-2 hover:bg-gray-50 transition-colors"
                    onClick={() => setActionsOpen(false)}
                  >
                    Print slip
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setActionsOpen(false);
                      setStatusModal((prev) => ({
                        ...prev,
                        open: true,
                        status: order.status,
                      }));
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-gray-50 transition-colors"
                  >
                    Update status
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        {/* Left column */}
        <div className="lg:col-span-2 space-y-5">
          {/* Products */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3 border-b bg-gray-50/50">
              <span
                className={`text-xs font-semibold px-2 py-1 rounded-full capitalize ${STATUS_STYLE[order.status] || ""}`}
              >
                {order.status}
              </span>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-gray-500 uppercase border-b">
                  <th className="px-5 py-3 text-left font-medium">Product</th>
                  <th className="px-5 py-3 text-center font-medium w-24">
                    Qty
                  </th>
                  <th className="px-5 py-3 text-right font-medium w-28">
                    Total
                  </th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {editItems.length === 0 && (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-5 py-6 text-center text-sm text-gray-400"
                    >
                      No products in this order — search below to add one.
                    </td>
                  </tr>
                )}
                {editItems.map((item, i) => {
                  const productHref = productHrefForOrderItem(item);
                  return (
                    <tr key={i} className="hover:bg-gray-50 transition-colors">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          {item.image ? (
                            productHref ? (
                              <Link
                                href={productHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Open ${item.title} product page`}
                                className="block h-12 w-12 shrink-0"
                              >
                                <img
                                  src={item.image}
                                  alt=""
                                  className="block h-12 w-12 shrink-0 rounded-lg object-cover border"
                                />
                              </Link>
                            ) : (
                              <img
                                src={item.image}
                                alt=""
                                className="block h-12 w-12 shrink-0 rounded-lg object-cover border"
                              />
                            )
                          ) : (
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border bg-gray-100 text-xs text-gray-400">
                              N/A
                            </div>
                          )}
                          <div>
                            {productHref ? (
                              <Link
                                href={productHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-medium text-gray-800 hover:underline"
                              >
                                {item.title}
                              </Link>
                            ) : (
                              <p className="font-medium text-gray-800">
                                {item.title}
                              </p>
                            )}
                            <p className="text-xs text-gray-500">
                              ৳ {item.price?.toLocaleString()}
                            </p>
                            {productVariantsMap[String(item.productId)]
                              ?.variants?.length ? (
                              <div className="mt-1.5">
                                <OrderItemVariantEditor
                                  product={
                                    productVariantsMap[String(item.productId)]
                                  }
                                  color={item.color}
                                  size={item.size}
                                  attributes={item.attributes}
                                  accent="dark"
                                  layout="dropdown"
                                  onChange={(sel) => updateItemVariant(i, sel)}
                                />
                              </div>
                            ) : (
                              variantLabel(item) && (
                                <p className="text-xs text-gray-500">
                                  {variantLabel(item)}
                                </p>
                              )
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-center">
                        <input
                          type="number"
                          min={1}
                          value={item.quantity}
                          disabled={saving}
                          onChange={(e) => updateItemQty(i, e.target.value)}
                          className="w-16 text-center border border-gray-200 px-2 py-1.5 rounded-xl text-sm outline-none transition focus:ring-2 focus:ring-[#1D1D1F] focus:border-[#1D1D1F]"
                        />
                      </td>
                      <td className="px-5 py-4 text-right font-semibold text-gray-800">
                        ৳ {(item.price * item.quantity).toLocaleString()}
                      </td>
                      <td className="px-2 py-4">
                        <button
                          type="button"
                          onClick={() => removeItem(i)}
                          disabled={saving}
                          className="text-gray-300 hover:text-red-500 disabled:opacity-30"
                          title="Remove item"
                        >
                          ×
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {/* Add product — search the catalog and append a new line item */}
            <div className="px-5 py-4 border-t">
              <div className="relative">
                <input
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  disabled={saving}
                  placeholder="Search products by name to add…"
                  className="w-full text-sm border border-gray-200 px-3 py-2 rounded-xl outline-none transition focus:ring-2 focus:ring-[#1D1D1F] focus:border-[#1D1D1F] disabled:opacity-60"
                />
                {productSearching && (
                  <span className="absolute right-3 top-2.5 text-xs text-gray-400">
                    …
                  </span>
                )}
                {productResults.length > 0 && (
                  <div className="absolute z-20 mt-1 w-full border border-gray-200 rounded-xl bg-white shadow-lg max-h-64 overflow-y-auto">
                    {productResults.map((p) => (
                      <button
                        key={p._id}
                        type="button"
                        onClick={() => addProduct(p)}
                        className="w-full flex items-center gap-3 text-left px-3 py-2 hover:bg-gray-50 border-b last:border-0"
                      >
                        {p.images?.[0]?.url && (
                          <img
                            src={p.images[0].url}
                            alt=""
                            className="w-8 h-8 rounded-lg object-cover shrink-0"
                          />
                        )}
                        <span className="flex-1 text-sm text-gray-800 truncate">
                          {p.title}
                        </span>
                        <span className="text-xs font-semibold text-gray-600 shrink-0">
                          ৳{(p.price || 0).toLocaleString()}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div className="px-5 py-4 border-t space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBookModalOpen(true)}
                  className="px-5 py-2.5 text-sm font-semibold rounded-xl bg-gray-900 text-white hover:bg-gray-800 transition-colors"
                >
                  Book Courier ▾
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLinkCourierForm({
                      courier: order.shipment?.courier || "pathao",
                      trackingId: order.shipment?.trackingId || "",
                    });
                    setLinkCourierOpen((v) => !v);
                  }}
                  className="px-4 py-2.5 text-sm font-medium rounded-xl border border-gray-300 bg-white text-gray-800 hover:bg-gray-50 transition-colors"
                >
                  {order.shipment?.trackingId ? "Edit Tracking ID" : "Link Tracking ID"}
                </button>
              </div>

              {linkCourierOpen && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 p-3">
                  <select
                    value={linkCourierForm.courier}
                    onChange={(e) =>
                      setLinkCourierForm((p) => ({ ...p, courier: e.target.value }))
                    }
                    className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="pathao">Pathao</option>
                    <option value="steadfast">Steadfast</option>
                    <option value="redx">RedX</option>
                  </select>
                  <input
                    type="text"
                    value={linkCourierForm.trackingId}
                    onChange={(e) =>
                      setLinkCourierForm((p) => ({ ...p, trackingId: e.target.value }))
                    }
                    placeholder="Consignment / Tracking ID"
                    className="flex-1 min-w-[180px] rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    disabled={saving}
                    onClick={saveLinkedCourier}
                    className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
                  >
                    {saving ? "Saving…" : "Save & Sync"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLinkCourierOpen(false)}
                    className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Payment summary */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3 border-b bg-gray-50/50">
              <span
                className={`text-xs font-semibold px-2 py-1 rounded-full ${PAYMENT_STYLE[order.paymentStatus] || ""}`}
              >
                {order.paymentStatus === "unpaid" ? "Due" : order.paymentStatus}
              </span>
            </div>
            <div className="px-5 py-4 space-y-2 text-sm">
              <div className="flex justify-between items-center py-1.5 border-b border-gray-50">
                {subtotalEdit ? (
                  <div className="flex items-center gap-2">
                    <span className="text-gray-500">Original Order</span>
                    <input
                      type="number"
                      min={0}
                      value={editSubtotal}
                      onChange={(e) =>
                        setEditSubtotal(Number(e.target.value) || 0)
                      }
                      className="w-24 border border-gray-200 px-2 py-1 rounded-xl text-sm outline-none transition focus:ring-2 focus:ring-[#1D1D1F] focus:border-[#1D1D1F]"
                    />
                    <button
                      type="button"
                      onClick={saveSubtotal}
                      disabled={saving}
                      className="text-xs text-gray-800 hover:underline"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditSubtotal(order.subtotal || 0);
                        setSubtotalEdit(false);
                      }}
                      className="text-xs text-gray-400 hover:underline"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSubtotalEdit(true)}
                    className="text-gray-800 hover:underline text-left"
                    title={`Original Order · ${fmt(order.createdAt)}`}
                  >
                    Edit Original Order
                  </button>
                )}
                <span className="font-medium">
                  ৳ {order.subtotal?.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between items-center py-1.5 border-b border-gray-50">
                {shippingEdit ? (
                  <div className="flex items-center gap-2">
                    <span className="text-gray-500">Shipping</span>
                    <input
                      type="number"
                      min={0}
                      value={editShipping}
                      onChange={(e) =>
                        setEditShipping(Number(e.target.value) || 0)
                      }
                      className="w-20 border border-gray-200 px-2 py-1 rounded-xl text-sm outline-none transition focus:ring-2 focus:ring-[#1D1D1F] focus:border-[#1D1D1F]"
                    />
                    <button
                      type="button"
                      onClick={saveShipping}
                      disabled={saving}
                      className="text-xs text-gray-800 hover:underline"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditShipping(order.shipping || 0);
                        setShippingEdit(false);
                      }}
                      className="text-xs text-gray-400 hover:underline"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShippingEdit(true)}
                    className="text-gray-800 hover:underline"
                  >
                    Edit Shipping Charge
                  </button>
                )}
                <span className="font-medium">
                  ৳ {order.shipping?.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between items-center py-1.5 border-b border-gray-50">
                {discountEdit ? (
                  <div className="flex items-center gap-2">
                    <span className="text-gray-500">Discount</span>
                    <input
                      type="number"
                      min={0}
                      value={editDiscount}
                      onChange={(e) =>
                        setEditDiscount(Number(e.target.value) || 0)
                      }
                      className="w-20 text-sm border border-gray-200 rounded-lg px-2 py-1"
                    />
                    <button
                      type="button"
                      onClick={saveDiscount}
                      disabled={saving}
                      className="text-xs text-gray-800 hover:underline"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditDiscount(order.discount || 0);
                        setDiscountEdit(false);
                      }}
                      className="text-xs text-gray-400 hover:underline"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setDiscountEdit(true)}
                    className="text-gray-800 hover:underline"
                  >
                    Apply Discount
                  </button>
                )}
                <span className="font-medium">
                  ৳ {order.discount?.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-gray-500">Paid Amount</span>
                <span className="font-medium">
                  ৳ {(paidAmount || 0).toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between py-1.5 font-semibold text-gray-900">
                <span>Due Amount</span>
                <span>৳ {dueAmount.toLocaleString()}</span>
              </div>
              <div className="flex justify-between py-1.5 text-gray-500 text-xs">
                <span>Subtotal ({itemCount} items)</span>
                <span>৳ {order.subtotal?.toLocaleString()}</span>
              </div>
              <div className="flex justify-between py-2 text-base font-bold border-t">
                <span>Total</span>
                <span>৳ {order.total?.toLocaleString()}</span>
              </div>
            </div>
            {order.paymentStatus !== "paid" && (
              <div className="px-5 py-4 border-t">
                <button
                  type="button"
                  onClick={markAsPaid}
                  disabled={saving}
                  className="w-full py-2.5 text-sm font-semibold rounded-lg bg-gray-900 text-white hover:bg-gray-800 disabled:opacity-60"
                >
                  {saving ? "Saving…" : "Mark as Paid"}
                </button>
              </div>
            )}
          </div>

          {/* Tracking */}
          {(order.shipment?.trackingUrl ||
            order.shipment?.trackingEvents?.length > 0) && (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
              <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-4">
                Tracking
              </h2>
              {order.shipment?.trackingUrl && (
                <a
                  href={order.shipment.trackingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-gray-800 hover:underline font-medium"
                >
                  Open live tracking link ↗
                </a>
              )}
              <div className="mt-4">
                <OrderTrackingTimeline order={order} />
              </div>
              <Link
                href={`/dashboard/shipment-tracking?order=${order._id}`}
                className="inline-block mt-3 text-sm text-gray-800 hover:underline"
              >
                Manage tracking →
              </Link>
            </div>
          )}

          {/* Status history — every status change with its reason, including
              cancellations made by the customer */}
          {order.statusHistory?.length > 0 && (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
              <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-4">
                Status History
              </h2>
              <div className="space-y-3">
                {[...order.statusHistory].reverse().map((ev, i) => {
                  const byCustomer = ev.changedBy === "customer";
                  const bySystem = ev.changedBy === "system";
                  return (
                    <div
                      key={i}
                      className="border border-gray-100 rounded-lg p-3 bg-gray-50/60"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        {ev.previousStatus && (
                          <>
                            <span
                              className={`text-xs px-2 py-0.5 rounded-full font-medium capitalize ${STATUS_STYLE[ev.previousStatus] || "bg-gray-100 text-gray-500"}`}
                            >
                              {ev.previousStatus}
                            </span>
                            <span className="text-gray-400 text-xs">→</span>
                          </>
                        )}
                        <span
                          className={`text-xs px-2 py-0.5 rounded-full font-semibold capitalize ${STATUS_STYLE[ev.newStatus] || "bg-gray-100 text-gray-500"}`}
                        >
                          {ev.newStatus}
                        </span>
                        <span
                          className={`text-xs px-2 py-0.5 rounded-full font-medium ${byCustomer ? "bg-orange-100 text-orange-700" : bySystem ? "bg-gray-100 text-gray-500" : "bg-gray-100 text-[#1D1D1F]"}`}
                        >
                          {byCustomer
                            ? "By customer"
                            : bySystem
                              ? "System"
                              : "By admin"}
                        </span>
                        <span className="text-xs text-gray-400 ml-auto whitespace-nowrap">
                          {ev.at ? fmt(ev.at) : ""}
                        </span>
                      </div>
                      {ev.reason && (
                        <p className="mt-1.5 text-sm text-gray-700">
                          <span className="text-xs font-medium text-gray-400 mr-1">
                            Reason:
                          </span>
                          {ev.reason}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right sidebar */}
        <div className="space-y-5">
          {/* Courier Score */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <h2 className="text-sm font-semibold text-gray-800 mb-3">
              Courier Score
            </h2>
            <p className="text-xs text-gray-500 mb-3">
              Customer's lifetime courier delivery history visit।
            </p>
            {order.customerUserId ? (
              <Link
                href={`/dashboard/customers/${order.customerUserId}/profile`}
                className="flex items-center justify-center gap-2 w-full py-2.5 text-sm font-medium rounded-lg border border-gray-200 hover:bg-gray-50 text-gray-700"
              >
                <span>👁</span> View Courier Score
              </Link>
            ) : (
              <p className="text-xs text-gray-400">
                Guest order — courier score unavailable (no linked customer
                account).
              </p>
            )}
          </div>

          {/* Customer Info */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-gray-800">
                Customer Info
              </h2>
              {!customerEditing && (
                <button
                  type="button"
                  onClick={() => setCustomerEditing(true)}
                  className="text-xs text-blue-600 hover:underline"
                >
                  Edit
                </button>
              )}
            </div>
            {!customerEditing ? (
              <div className="space-y-3 text-sm">
                <div>
                  <p className="font-semibold text-gray-900">
                    {billing.name || "—"}
                  </p>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-gray-700">{billing.phone || "—"}</span>
                  {billing.secondaryPhone && (
                    <span className="text-xs text-gray-500">
                      Secondary: {billing.secondaryPhone}
                    </span>
                  )}
                </div>
                <p className="text-gray-500 text-xs">
                  {billing.email || order.userEmail || "No email address"}
                </p>
                <div>
                  <p className="text-xs text-gray-400 mb-1">Shipping Address</p>
                  <p className="text-gray-700 break-words break-all">{address || "—"}</p>
                </div>
                <p className="text-xs text-gray-400">
                  Billing: Same as shipping address
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {[
                  ["name", "Name *"],
                  ["phone", "Phone *"],
                  ["secondaryPhone", "Secondary Phone"],
                  ["email", "Email"],
                  ["city", "City"],
                  ["zone", "Zone"],
                  ["area", "Area"],
                  ["address", "Address"],
                  ["note", "Note"],
                ].map(([key, label]) => (
                  <div key={key}>
                    <label className="block text-xs text-gray-500 mb-1">
                      {label}
                    </label>
                    <input
                      value={customerForm[key]}
                      onChange={(e) => {
                        const rawVal = e.target.value;
                        const val =
                          key === "phone" || key === "secondaryPhone"
                            ? normalizePhoneDigits(rawVal)
                            : rawVal;
                        setCustomerForm((prev) => ({
                          ...prev,
                          [key]: val,
                        }));
                      }}
                      className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2"
                    />
                  </div>
                ))}
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={saveCustomerDetails}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg bg-gray-800 text-white hover:bg-[#1D1D1F] disabled:opacity-60"
                  >
                    {saving ? "Saving…" : "Save"}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setCustomerEditing(false)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {statusModal.open && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border p-5 space-y-4">
            <h3 className="text-lg font-semibold text-gray-900">
              Update status
            </h3>
            <div>
              <label className="block text-xs text-gray-500 mb-1">
                New status
              </label>
              <select
                value={statusModal.status}
                onChange={(e) =>
                  setStatusModal((prev) => ({
                    ...prev,
                    status: e.target.value,
                  }))
                }
                className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2"
              >
                {[
                  "pending",
                  "accepted",
                  "rejected",
                  "confirmed",
                  "processing",
                  "shipped",
                  "delivered",
                  "returned",
                  "failed",
                  "cancelled",
                ].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">
                Reason <span className="text-gray-800">*</span>
              </label>
              <textarea
                value={statusModal.reason}
                onChange={(e) =>
                  setStatusModal((prev) => ({
                    ...prev,
                    reason: e.target.value,
                  }))
                }
                rows={3}
                placeholder="Why are you changing this status?"
                className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() =>
                  setStatusModal({
                    open: false,
                    status: order.status,
                    reason: "",
                    submitting: false,
                  })
                }
                className="px-4 py-2 text-sm rounded-lg border hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={updateStatus}
                disabled={statusModal.submitting}
                className="px-4 py-2 text-sm rounded-lg bg-gray-800 text-white hover:bg-[#1D1D1F] disabled:opacity-60"
              >
                {statusModal.submitting ? "Saving…" : "Update"}
              </button>
            </div>
          </div>
        </div>
      )}

      <BookWithCourierModal
        order={order}
        open={bookModalOpen}
        onClose={() => setBookModalOpen(false)}
        onBooked={handleBooked}
      />
    </div>
  );
}
