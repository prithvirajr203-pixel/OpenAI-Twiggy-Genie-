"use client";

import { useState } from "react";
import { ShoppingBag, Plus, Minus, Trash2, Clock, AlertTriangle, CheckCircle2 } from "lucide-react";
import { CartState, OrderPreview } from "@/lib/api";

interface CartPanelProps {
  cart: CartState | null;
  pendingPreview: OrderPreview | null;
  onUpdateQty: (itemId: number, qty: number) => void;
  onRemoveItem: (itemId: number) => void;
  onClearCart: () => void;
  onPreviewOrder: () => void;
  onConfirmOrder: (confirmationId: string, highValueAck: boolean) => void;
  loading?: boolean;
}

export function CartPanel({
  cart,
  pendingPreview,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onPreviewOrder,
  onConfirmOrder,
  loading,
}: CartPanelProps) {
  const [highValueAck, setHighValueAck] = useState(false);

  const isEmpty = !cart || cart.items.length === 0;

  return (
    <aside className="w-80 xl:w-96 shrink-0 bg-white border-l border-cream-200 flex flex-col h-full">
      <div className="px-5 py-4 border-b border-cream-200 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-coral-100 text-coral-600 flex items-center justify-center">
            <ShoppingBag className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-bold text-sm text-indigoGenie-900">Your Cart</h2>
            <p className="text-[11px] text-indigoGenie-700/60">
              {isEmpty ? "No items yet" : `${cart.item_count} item(s) · ${cart.restaurant_name}`}
            </p>
          </div>
        </div>
        {!isEmpty && (
          <button
            onClick={onClearCart}
            className="text-xs text-red-500 hover:text-red-700 font-medium"
          >
            Clear
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-3">
        {isEmpty ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
            <div className="w-14 h-14 rounded-2xl bg-cream-100 flex items-center justify-center mb-3">
              <ShoppingBag className="w-6 h-6 text-indigoGenie-700/40" />
            </div>
            <p className="text-sm font-semibold text-indigoGenie-900">Your cart is empty</p>
            <p className="text-xs text-indigoGenie-700/60 mt-1">
              Ask Genie to find dishes matching your diet, allergens, and budget.
            </p>
          </div>
        ) : (
          <>
            {cart.estimated_eta_minutes && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-indigoGenie-100/60 text-indigoGenie-800 text-xs font-medium">
                <Clock className="w-3.5 h-3.5" />
                Estimated delivery in ~{cart.estimated_eta_minutes} mins
              </div>
            )}

            {cart.items.map((item) => (
              <div
                key={item.item_id}
                className="rounded-2xl border border-cream-200 bg-cream-50 p-3.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-block w-2.5 h-2.5 rounded-full ${
                          item.veg_type === "veg"
                            ? "bg-emerald-600"
                            : item.veg_type === "egg"
                            ? "bg-amber-500"
                            : "bg-red-600"
                        }`}
                      />
                      <span className="text-xs font-semibold text-indigoGenie-900">
                        {item.dish_name}
                      </span>
                    </div>
                    <p className="text-[11px] text-indigoGenie-700/60 mt-0.5">
                      ₹{item.unit_price} each
                      {item.jain_friendly ? " · Jain" : ""}
                    </p>
                  </div>
                  <button
                    onClick={() => onRemoveItem(item.item_id)}
                    className="text-indigoGenie-700/40 hover:text-red-500 transition"
                    aria-label="Remove item"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <div className="inline-flex items-center gap-2 bg-white border border-cream-200 rounded-xl px-1.5 py-1">
                    <button
                      onClick={() => onUpdateQty(item.item_id, item.quantity - 1)}
                      className="w-6 h-6 rounded-lg hover:bg-cream-100 flex items-center justify-center"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="text-xs font-bold w-4 text-center">{item.quantity}</span>
                    <button
                      onClick={() => onUpdateQty(item.item_id, item.quantity + 1)}
                      className="w-6 h-6 rounded-lg hover:bg-cream-100 flex items-center justify-center"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                  <span className="text-xs font-bold text-indigoGenie-900">
                    ₹{item.line_total}
                  </span>
                </div>
              </div>
            ))}

            {cart.high_value_requires_confirmation && (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 flex items-start gap-2 text-amber-900 text-xs">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <span>
                  This order exceeds <strong>₹2,000</strong>. Additional explicit confirmation is required before placement.
                </span>
              </div>
            )}

            {pendingPreview && (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5 space-y-2.5">
                <div className="flex items-center gap-1.5 text-emerald-800 text-xs font-bold">
                  <CheckCircle2 className="w-4 h-4" />
                  Order Preview Ready
                </div>
                <p className="text-[11px] text-emerald-900/80">
                  Confirmation ID issued securely by backend. Review and click confirm to place.
                </p>
                {pendingPreview.high_value_requires_confirmation && (
                  <label className="flex items-start gap-2 text-[11px] text-amber-900 bg-amber-50 p-2 rounded-lg border border-amber-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={highValueAck}
                      onChange={(e) => setHighValueAck(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>I explicitly confirm placing this high-value order of ₹{pendingPreview.total}.</span>
                  </label>
                )}
                <button
                  disabled={loading || (pendingPreview.high_value_requires_confirmation && !highValueAck)}
                  onClick={() => onConfirmOrder(pendingPreview.confirmation_id, highValueAck)}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition disabled:opacity-50"
                >
                  Confirm & Place Order · ₹{pendingPreview.total}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {!isEmpty && (
        <div className="p-5 border-t border-cream-200 bg-cream-50/70 space-y-3">
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between text-indigoGenie-700/80">
              <span>Subtotal</span>
              <span>₹{cart.subtotal}</span>
            </div>
            <div className="flex justify-between text-indigoGenie-700/80">
              <span>Delivery fee</span>
              <span>₹{cart.delivery_fee}</span>
            </div>
            <div className="flex justify-between text-indigoGenie-700/80">
              <span>Taxes (5%)</span>
              <span>₹{cart.tax}</span>
            </div>
            <div className="flex justify-between text-sm font-bold text-indigoGenie-900 pt-2 border-t border-cream-200">
              <span>Final Total</span>
              <span>₹{cart.total}</span>
            </div>
          </div>

          <button
            disabled={loading}
            onClick={onPreviewOrder}
            className="w-full py-3 rounded-xl bg-coral-500 hover:bg-coral-600 text-white text-sm font-bold transition shadow-sm disabled:opacity-60"
          >
            Preview Order
          </button>
        </div>
      )}
    </aside>
  );
}
