"use client";

import { useEffect, useState } from "react";
import { X, Package, CheckCircle2, Clock } from "lucide-react";
import { api, API_URL, OrderRecord } from "@/lib/api";

const STEPS = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];

interface OrdersPanelProps {
  token: string;
  onClose: () => void;
}

export function OrdersPanel({ token, onClose }: OrdersPanelProps) {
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

  // Subscribe to SSE for the most recent active order
  useEffect(() => {
    const active = orders.find((o) => !["DELIVERED", "CANCELLED"].includes(o.status));
    if (!active) return;
    const es = new EventSource(`${API_URL}/api/orders/${active.order_id}/stream?token=${encodeURIComponent(token)}`);
    es.addEventListener("status", (ev) => {
      try {
        const updated: OrderRecord = JSON.parse((ev as MessageEvent).data);
        setOrders((prev) => prev.map((o) => (o.order_id === updated.order_id ? updated : o)));
      } catch {
        // ignore parse errors
      }
    });
    return () => es.close();
  }, [orders.map((o) => o.order_id + o.status).join("|"), token]);

  const handleCancel = async (orderId: string) => {
    await api.cancelOrder(token, orderId);
    loadOrders();
  };

  return (
    <div className="fixed inset-0 z-50 bg-indigoGenie-900/40 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl w-full max-w-2xl max-h-[82vh] flex flex-col overflow-hidden shadow-2xl border border-cream-200">
        <div className="px-6 py-4 border-b border-cream-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Package className="w-5 h-5 text-coral-500" />
            <div>
              <h2 className="font-bold text-lg text-indigoGenie-900">My Orders</h2>
              <p className="text-xs text-indigoGenie-700/60">Live tracking via SSE</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-cream-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {loading ? (
            <div className="text-center py-10 text-sm text-indigoGenie-700/60">Loading orders...</div>
          ) : orders.length === 0 ? (
            <div className="text-center py-10 text-sm text-indigoGenie-700/60">
              No orders yet. Ask Genie to place your first safe order!
            </div>
          ) : (
            orders.map((o) => {
              const stepIdx = STEPS.indexOf(o.status);
              const cancellable = o.status === "PLACED" || o.status === "ACCEPTED";
              return (
                <div
                  key={o.order_id}
                  className="rounded-2xl border border-cream-200 bg-cream-50 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-bold text-sm text-indigoGenie-900">
                        {o.restaurant_name} · <span className="text-indigoGenie-700/70">{o.order_id}</span>
                      </p>
                      <p className="text-xs text-indigoGenie-700/70 mt-0.5">
                        ₹{o.total} · {o.items.map((i) => `${i.quantity}× ${i.dish_name}`).join(", ")}
                      </p>
                    </div>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                        o.status === "CANCELLED"
                          ? "bg-red-100 text-red-700"
                          : o.status === "DELIVERED"
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-indigoGenie-100 text-indigoGenie-800"
                      }`}
                    >
                      {o.status.replace(/_/g, " ")}
                    </span>
                  </div>

                  {o.status !== "CANCELLED" && (
                    <div className="flex items-center gap-1.5 pt-1">
                      {STEPS.map((st, idx) => (
                        <div key={st} className="flex-1 flex flex-col gap-1">
                          <div
                            className={`h-1.5 rounded-full transition-all ${
                              idx <= stepIdx ? "bg-coral-500" : "bg-cream-200"
                            }`}
                          />
                          <span className="text-[9px] font-medium text-indigoGenie-700/60 truncate">
                            {st.replace(/_/g, " ")}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1 text-xs text-indigoGenie-700/70">
                    <span className="flex items-center gap-1">
                      {o.status === "DELIVERED" ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Clock className="w-3.5 h-3.5" />
                      )}
                      ETA ~{o.estimated_eta_minutes} mins
                    </span>
                    {cancellable && (
                      <button
                        onClick={() => handleCancel(o.order_id)}
                        className="text-red-600 hover:underline font-semibold"
                      >
                        Cancel Order
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
