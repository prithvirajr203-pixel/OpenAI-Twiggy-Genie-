"use client";

import { useEffect, useState } from "react";
import { Package, CheckCircle2, Clock, MapPin, RefreshCw } from "lucide-react";
import { api, API_URL, OrderRecord } from "@/lib/api";

const STEPS = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];

interface OrdersViewProps {
  token: string;
}

export function OrdersView({ token }: OrdersViewProps) {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const loadOrders = () => {
    api
      .listOrders(token)
      .then((res) => setOrders(res.orders))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadOrders();
    const timer = setInterval(loadOrders, 4000);
    return () => clearInterval(timer);
  }, [token]);

  useEffect(() => {
    const active = orders.find((o) => !["DELIVERED", "CANCELLED"].includes(o.status));
    if (!active) return;
    const es = new EventSource(
      `${API_URL}/api/orders/${active.order_id}/stream?token=${encodeURIComponent(token)}`
    );
    es.addEventListener("status", (ev) => {
      try {
        const updated: OrderRecord = JSON.parse((ev as MessageEvent).data);
        setOrders((prev) =>
          prev.map((o) => (o.order_id === updated.order_id ? updated : o))
        );
      } catch {
        // ignore parse error
      }
    });
    return () => es.close();
  }, [orders.map((o) => o.order_id + o.status).join("|"), token]);

  const handleCancel = async (orderId: string) => {
    await api.cancelOrder(token, orderId);
    loadOrders();
  };

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center">
            <Package className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-charcoal-900">My Orders & Live Tracking</h1>
            <p className="text-xs text-charcoal-500">
              Real-time status updates via SSE order stream
            </p>
          </div>
        </div>
        <button
          onClick={loadOrders}
          className="px-3.5 py-2 rounded-xl bg-white border border-cream-200 text-xs font-bold text-charcoal-800 hover:bg-cream-100 inline-flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {loading ? (
        <div className="bg-white rounded-3xl border border-cream-200 p-12 text-center text-sm text-charcoal-500">
          Loading your orders...
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white rounded-3xl border border-cream-200 p-12 text-center">
          <Package className="w-10 h-10 text-charcoal-500/40 mx-auto mb-3" />
          <p className="text-base font-extrabold text-charcoal-900">No orders placed yet</p>
          <p className="text-xs text-charcoal-500 mt-1">
            Add dishes to your cart or ask Twiggy Genie AI to help you order.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((o) => {
            const stepIdx = STEPS.indexOf(o.status);
            const cancellable = o.status === "PLACED" || o.status === "ACCEPTED";
            return (
              <div
                key={o.order_id}
                className="bg-white rounded-3xl border border-cream-200 p-6 shadow-sm space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-base text-charcoal-900">
                        {o.restaurant_name}
                      </span>
                      <span className="text-xs font-mono font-bold text-charcoal-500 bg-cream-100 px-2 py-0.5 rounded-lg">
                        {o.order_id}
                      </span>
                    </div>
                    <p className="text-xs text-charcoal-500 mt-1 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-brand-500" />
                      {o.delivery_address}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-base font-extrabold text-charcoal-900">₹{o.total}</span>
                    <span
                      className={`text-xs font-extrabold px-3 py-1 rounded-full ${
                        o.status === "CANCELLED"
                          ? "bg-red-100 text-red-700"
                          : o.status === "DELIVERED"
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-brand-50 text-brand-700"
                      }`}
                    >
                      {o.status.replace(/_/g, " ")}
                    </span>
                  </div>
                </div>

                {/* Items */}
                <div className="rounded-2xl bg-cream-50 border border-cream-200 p-3.5 text-xs text-charcoal-800 space-y-1">
                  {o.items.map((i, idx) => (
                    <div key={`${i.dish_id}-${idx}`} className="flex justify-between">
                      <span className="font-semibold">
                        {i.quantity}× {i.dish_name}
                      </span>
                      <span className="font-bold">₹{i.line_total}</span>
                    </div>
                  ))}
                </div>

                {/* 5-Step Progress */}
                {o.status !== "CANCELLED" && (
                  <div className="grid grid-cols-5 gap-2 pt-1">
                    {STEPS.map((st, idx) => (
                      <div key={st} className="space-y-1.5">
                        <div
                          className={`h-2 rounded-full transition-all ${
                            idx <= stepIdx ? "bg-brand-500" : "bg-cream-200"
                          }`}
                        />
                        <span
                          className={`block text-[10px] font-bold truncate ${
                            idx <= stepIdx ? "text-charcoal-900" : "text-charcoal-500"
                          }`}
                        >
                          {st.replace(/_/g, " ")}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-cream-200 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-charcoal-700">
                    {o.status === "DELIVERED" ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Clock className="w-4 h-4 text-brand-500" />
                    )}
                    Estimated delivery: ~{o.estimated_eta_minutes} mins
                  </span>
                  {cancellable && (
                    <button
                      onClick={() => handleCancel(o.order_id)}
                      className="text-red-600 hover:underline font-bold"
                    >
                      Cancel Order
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
