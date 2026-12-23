"use client";

import { useState } from "react";
import {
  X,
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  Clock,
  AlertTriangle,
  CheckCircle2,
  MapPin,
} from "lucide-react";
import { CartState, OrderPreview } from "@/lib/api";
import { getDishImage } from "@/lib/foodImages";

interface CartDrawerProps {
  open: boolean;
  cart: CartState | null;
  pendingPreview: OrderPreview | null;
  loading?: boolean;
  onClose: () => void;
  onUpdateQty: (itemId: number, qty: number) => void;
  onRemoveItem: (itemId: number) => void;
  onClearCart: () => void;
  onPreviewOrder: () => void;
  onConfirmOrder: (confirmationId: string, highValueAck: boolean) => void;
}

export function CartDrawer({
  open,
  cart,
  pendingPreview,
  loading,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onPreviewOrder,
  onConfirmOrder,
}: CartDrawerProps) {
  const [highValueAck, setHighValueAck] = useState(false);

  if (!open) return null;

  const isEmpty = !cart || cart.items.length === 0;
  const vegTypes = new Set((cart?.items || []).map((i) => i.veg_type));
  const isMixedCart = vegTypes.has("veg") && (vegTypes.has("nonveg") || vegTypes.has("egg"));

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-charcoal-900/45 backdrop-blur-sm">
      <div className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl border-l border-cream-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-cream-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-extrabold text-base text-charcoal-900">Your Cart</h2>
              <p className="text-xs text-charcoal-500">
                {isEmpty ? "No items yet" : `${cart.item_count} item(s) · ${cart.restaurant_name}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!isEmpty && (
              <button
                onClick={onClearCart}
                className="text-xs font-bold text-red-600 hover:text-red-700 px-2.5 py-1.5 rounded-lg hover:bg-red-50"
              >
                Clear Cart
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-cream-100 text-charcoal-700"
              aria-label="Close cart"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-cream-50">
          {isEmpty ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 px-6">
              <div className="w-16 h-16 rounded-2xl bg-white border border-cream-200 flex items-center justify-center mb-4 shadow-sm">
                <ShoppingBag className="w-7 h-7 text-charcoal-500/50" />
              </div>
              <p className="text-base font-extrabold text-charcoal-900">Your cart is empty</p>
              <p className="text-xs text-charcoal-500 mt-1.5">
                Browse restaurants or ask Twiggy Genie AI to discover and add safe dishes.
              </p>
            </div>
          ) : (
            <>
              {cart.estimated_eta_minutes && (
                <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white border border-cream-200 text-charcoal-800 text-xs font-bold">
                  <Clock className="w-4 h-4 text-brand-500" />
                  Estimated delivery in ~{cart.estimated_eta_minutes} mins
                </div>
              )}

              {isMixedCart && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex items-start gap-2 text-amber-900 text-xs">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    <strong>Mixed-cart notice:</strong> Your cart contains both vegetarian and non-vegetarian items.
                  </span>
                </div>
              )}

              {cart.items.map((item) => (
                <div
                  key={item.item_id}
                  className="rounded-2xl border border-cream-200 bg-white p-3.5 flex gap-3 shadow-sm"
                >
                  <img
                    src={getDishImage(item.dish_name, item.dish_id)}
                    alt={item.dish_name}
                    className="w-16 h-16 rounded-xl object-cover shrink-0 bg-cream-200"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-block w-2.5 h-2.5 rounded-full shrink-0 ${
                              item.veg_type === "veg"
                                ? "bg-emerald-600"
                                : item.veg_type === "egg"
                                ? "bg-amber-500"
                                : "bg-red-600"
                            }`}
                          />
                          <span className="text-xs font-extrabold text-charcoal-900 line-clamp-1">
                            {item.dish_name}
                          </span>
                        </div>
                        <p className="text-[11px] text-charcoal-500 mt-0.5">
                          ₹{item.unit_price} each{item.jain_friendly ? " · Jain" : ""}
                        </p>
                      </div>
                      <button
                        onClick={() => onRemoveItem(item.item_id)}
                        className="text-charcoal-500 hover:text-red-600 transition"
                        aria-label="Remove item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between mt-2.5">
                      <div className="inline-flex items-center gap-2 bg-cream-100 border border-cream-200 rounded-xl px-1.5 py-1">
                        <button
                          onClick={() => onUpdateQty(item.item_id, item.quantity - 1)}
                          className="w-6 h-6 rounded-lg hover:bg-white flex items-center justify-center"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="text-xs font-extrabold w-4 text-center">
                          {item.quantity}
                        </span>
                        <button
                          onClick={() => onUpdateQty(item.item_id, item.quantity + 1)}
                          className="w-6 h-6 rounded-lg hover:bg-white flex items-center justify-center"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <span className="text-xs font-extrabold text-charcoal-900">
                        ₹{item.line_total}
                      </span>
                    </div>
                  </div>
                </div>
              ))}

              {cart.high_value_requires_confirmation && (
                <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 flex items-start gap-2 text-amber-900 text-xs">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    This order exceeds <strong>₹2,000</strong>. Explicit high-value acknowledgement is required before placement.
                  </span>
                </div>
              )}

              {/* Checkout & Order Preview Card */}
              {pendingPreview && (
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-emerald-800 text-xs font-extrabold">
                      <CheckCircle2 className="w-4 h-4" />
                      Checkout Preview Ready
                    </span>
                    <span className="text-[11px] font-bold text-emerald-700">
                      ETA ~{pendingPreview.estimated_eta_minutes}m
                    </span>
                  </div>

                  <div className="text-[11px] text-emerald-900/80 space-y-1">
                    <p className="font-bold text-emerald-950">{pendingPreview.restaurant_name}</p>
                    <p className="flex items-center gap-1">
                      <MapPin className="w-3 h-3" />
                      {pendingPreview.delivery_address}
                    </p>
                  </div>

                  {pendingPreview.high_value_requires_confirmation && (
                    <label className="flex items-start gap-2 text-[11px] text-amber-900 bg-amber-50 p-2.5 rounded-xl border border-amber-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={highValueAck}
                        onChange={(e) => setHighValueAck(e.target.checked)}
                        className="mt-0.5"
                      />
                      <span>
                        I explicitly acknowledge and confirm placing this high-value order of ₹{pendingPreview.total} (above ₹2,000).
                      </span>
                    </label>
                  )}

                  <button
                    disabled={
                      loading ||
                      (pendingPreview.high_value_requires_confirmation && !highValueAck)
                    }
                    onClick={() => onConfirmOrder(pendingPreview.confirmation_id, highValueAck)}
                    className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition disabled:opacity-50 shadow-sm"
                  >
                    Confirm & Place Order · ₹{pendingPreview.total}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Breakdown */}
        {!isEmpty && (
          <div className="p-5 border-t border-cream-200 bg-white space-y-3">
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-charcoal-700">
                <span>Item Subtotal</span>
                <span className="font-semibold">₹{cart.subtotal}</span>
              </div>
              <div className="flex justify-between text-charcoal-700">
                <span>Delivery Fee</span>
                <span className="font-semibold">₹{cart.delivery_fee}</span>
              </div>
              <div className="flex justify-between text-charcoal-700">
                <span>Taxes (5%)</span>
                <span className="font-semibold">₹{cart.tax}</span>
              </div>
              <div className="flex justify-between text-sm font-extrabold text-charcoal-900 pt-2 border-t border-cream-200">
                <span>Final Total</span>
                <span>₹{cart.total}</span>
              </div>
            </div>

            <button
              disabled={loading}
              onClick={onPreviewOrder}
              className="w-full py-3 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-sm font-extrabold transition shadow-sm disabled:opacity-60"
            >
              Preview Order & Checkout
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
