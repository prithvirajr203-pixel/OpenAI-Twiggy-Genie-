"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sparkles,
  Send,
  Plus,
  Store,
  Package,
  SlidersHorizontal,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Loader2,
  MessageSquare,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import {
  api,
  API_URL,
  CartState,
  ChatMessageItem,
  ChatSessionSummary,
  OrderPreview,
  ToolEvent,
  UserProfile,
} from "@/lib/api";
import { AuthModal } from "@/components/AuthModal";
import { CartPanel } from "@/components/CartPanel";
import { ExploreRestaurantsModal } from "@/components/ExploreRestaurantsModal";
import { OrdersPanel } from "@/components/OrdersPanel";
import { ProfilePanel } from "@/components/ProfilePanel";

const EXAMPLE_PROMPTS = [
  "Find spicy vegetarian food under ₹300",
  "Order Jain-friendly dinner",
  "Find food arriving within 30 minutes",
  "Show my previous orders",
];

export default function HomePage() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const [sessions, setSessions] = useState<ChatSessionSummary[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);

  const [cart, setCart] = useState<CartState | null>(null);
  const [pendingPreview, setPendingPreview] = useState<OrderPreview | null>(null);
  const [busyCart, setBusyCart] = useState(false);

  const [showExplore, setShowExplore] = useState(false);
  const [showOrders, setShowOrders] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    const saved = localStorage.getItem("twiggy_token");
    if (saved) {
      api
        .getProfile(saved)
        .then((u) => {
          setToken(saved);
          setUser(u);
        })
        .catch(() => localStorage.removeItem("twiggy_token"))
        .finally(() => setHydrated(true));
    } else {
      setHydrated(true);
    }
  }, []);

  const refreshCart = async (tok: string) => {
    const c = await api.getCart(tok);
    setCart(c);
  };

  const refreshSessions = async (tok: string) => {
    const res = await api.listSessions(tok);
    setSessions(res.sessions);
  };

  useEffect(() => {
    if (!token) return;
    refreshCart(token);
    refreshSessions(token);
  }, [token]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

  const handleAuthSuccess = (tok: string, u: UserProfile) => {
    localStorage.setItem("twiggy_token", tok);
    setToken(tok);
    setUser(u);
  };

  const handleLogout = async () => {
    if (token) {
      await api.logout(token).catch(() => {});
    }
    localStorage.removeItem("twiggy_token");
    setToken(null);
    setUser(null);
    setMessages([]);
    setCart(null);
    setSessionId(null);
    setPendingPreview(null);
  };

  const sendMessage = async (textOverride?: string) => {
    if (!token) return;
    const text = (textOverride ?? input).trim();
    if (!text || streaming) return;
    setInput("");

    const userMsg: ChatMessageItem = {
      id: `u_${Date.now()}`,
      role: "user",
      content: text,
    };
    const botId = `a_${Date.now()}`;
    const botMsg: ChatMessageItem = {
      id: botId,
      role: "assistant",
      content: "",
      tool_events: [],
    };
    setMessages((prev) => [...prev, userMsg, botMsg]);
    setStreaming(true);

    try {
      const resp = await fetch(`${API_URL}/api/chat/stream`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ session_id: sessionId, message: text }),
      });

      if (!resp.ok || !resp.body) {
        throw new Error(`Stream error (${resp.status})`);
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let currentEvent = "message";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (line.startsWith("event:")) {
            currentEvent = line.slice(6).trim();
          } else if (line.startsWith("data:")) {
            const payloadStr = line.slice(5).trim();
            if (!payloadStr) continue;
            const data = JSON.parse(payloadStr);

            if (currentEvent === "session") {
              setSessionId(data.session_id);
            } else if (currentEvent === "tool_start") {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === botId
                    ? {
                        ...m,
                        tool_events: [
                          ...(m.tool_events || []),
                          { tool: data.tool, label: data.label, input: data.input, status: "running" },
                        ],
                      }
                    : m
                )
              );
            } else if (currentEvent === "tool_result") {
              setMessages((prev) =>
                prev.map((m) => {
                  if (m.id !== botId) return m;
                  const evs: ToolEvent[] = [...(m.tool_events || [])];
                  const idx = evs.findIndex((e) => e.tool === data.tool && e.status === "running");
                  const updated: ToolEvent = {
                    tool: data.tool,
                    label: data.label,
                    input: data.input,
                    status: data.status,
                    output_summary: data.output_summary,
                  };
                  if (idx >= 0) evs[idx] = updated;
                  else evs.push(updated);
                  return { ...m, tool_events: evs };
                })
              );
            } else if (currentEvent === "token") {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === botId ? { ...m, content: m.content + data.text } : m
                )
              );
            } else if (currentEvent === "done") {
              if (data.pending_confirmation) {
                setPendingPreview(data.pending_confirmation);
              }
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === botId
                    ? {
                        ...m,
                        recommended_restaurants: data.recommended_restaurants || [],
                        recommended_dishes: data.recommended_dishes || [],
                        pending_confirmation: data.pending_confirmation || null,
                      }
                    : m
                )
              );
            }
          }
        }
      }
      await refreshCart(token);
      await refreshSessions(token);
    } catch (err: any) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === botId
            ? { ...m, content: err.message || "Something went wrong talking to Genie." }
            : m
        )
      );
    } finally {
      setStreaming(false);
    }
  };

  const handlePreviewOrder = async () => {
    if (!token) return;
    setBusyCart(true);
    try {
      const prev = await api.previewOrder(token);
      setPendingPreview(prev);
      notify("Order preview generated with secure confirmation ID.");
    } catch (err: any) {
      notify(err.message);
    } finally {
      setBusyCart(false);
    }
  };

  const handleConfirmOrder = async (confirmationId: string, highValueAck: boolean) => {
    if (!token) return;
    setBusyCart(true);
    try {
      const order = await api.placeOrder(token, confirmationId, highValueAck);
      setPendingPreview(null);
      await refreshCart(token);
      notify(`Order ${order.order_id} placed successfully!`);
      setShowOrders(true);
    } catch (err: any) {
      notify(err.message);
    } finally {
      setBusyCart(false);
    }
  };

  if (!hydrated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream-100">
        <Loader2 className="w-6 h-6 animate-spin text-indigoGenie-700" />
      </div>
    );
  }

  if (!token || !user) {
    return <AuthModal onSuccess={handleAuthSuccess} />;
  }

  return (
    <div className="h-screen flex overflow-hidden bg-cream-100">
      {/* LEFT SIDEBAR */}
      <aside className="w-64 shrink-0 bg-indigoGenie-900 text-white flex flex-col hidden md:flex">
        <div className="p-5 flex items-center gap-2.5 border-b border-white/10">
          <div className="w-9 h-9 rounded-xl bg-coral-500 flex items-center justify-center shadow-lg">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <p className="font-bold text-sm leading-tight">Twiggy Genie</p>
            <p className="text-[10px] text-indigo-200/70">MCP-Powered Ordering</p>
          </div>
        </div>

        <div className="p-3 space-y-1.5">
          <button
            onClick={() => {
              setSessionId(null);
              setMessages([]);
            }}
            className="w-full py-2.5 px-3 rounded-xl bg-coral-500 hover:bg-coral-600 text-xs font-bold flex items-center gap-2 transition"
          >
            <Plus className="w-4 h-4" /> New Conversation
          </button>

          <button
            onClick={() => setShowExplore(true)}
            className="w-full py-2 px-3 rounded-xl hover:bg-white/10 text-xs font-medium flex items-center gap-2.5 text-indigo-100 transition"
          >
            <Store className="w-4 h-4" /> Explore Restaurants
          </button>

          <button
            onClick={() => setShowOrders(true)}
            className="w-full py-2 px-3 rounded-xl hover:bg-white/10 text-xs font-medium flex items-center gap-2.5 text-indigo-100 transition"
          >
            <Package className="w-4 h-4" /> My Orders
          </button>

          <button
            onClick={() => setShowProfile(true)}
            className="w-full py-2 px-3 rounded-xl hover:bg-white/10 text-xs font-medium flex items-center gap-2.5 text-indigo-100 transition"
          >
            <SlidersHorizontal className="w-4 h-4" /> Saved Preferences
          </button>
        </div>

        <div className="px-4 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-indigo-200/50">
          Recent Chats
        </div>
        <div className="flex-1 overflow-y-auto px-3 space-y-1">
          {sessions.length === 0 ? (
            <p className="text-[11px] text-indigo-200/40 px-2 py-2">No conversations yet</p>
          ) : (
            sessions.slice(0, 12).map((s) => (
              <button
                key={s.id}
                onClick={() => setSessionId(s.id)}
                className={`w-full text-left px-2.5 py-2 rounded-lg text-xs truncate flex items-center gap-2 transition ${
                  sessionId === s.id
                    ? "bg-white/15 text-white font-semibold"
                    : "text-indigo-100/70 hover:bg-white/5"
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{s.title}</span>
              </button>
            ))
          )}
        </div>

        <div className="p-4 border-t border-white/10 bg-indigoGenie-900/60">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-bold truncate">{user.name}</p>
              <p className="text-[10px] text-indigo-200/70 truncate">
                {user.city} · {user.diet.toUpperCase()}
              </p>
            </div>
            <button
              onClick={handleLogout}
              className="p-2 rounded-lg hover:bg-white/10 text-indigo-200"
              title="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* MAIN CHAT AREA */}
      <main className="flex-1 flex flex-col min-w-0 bg-gradient-to-b from-cream-50 to-cream-100">
        <header className="px-6 py-3.5 bg-white/80 backdrop-blur border-b border-cream-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span className="text-xs font-semibold text-indigoGenie-800">
              Active Guardrails: <strong className="uppercase">{user.diet}</strong>
              {user.allergens.length > 0 ? ` · No ${user.allergens.join(", ")}` : ""}
              {` · Budget ₹${user.budget}`}
            </span>
          </div>
          <div className="flex items-center gap-2 md:hidden">
            <button
              onClick={() => setShowOrders(true)}
              className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-cream-100"
            >
              Orders
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-4 md:px-10 py-6">
          {messages.length === 0 ? (
            <div className="max-w-2xl mx-auto py-12 text-center">
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigoGenie-100 text-indigoGenie-800 text-xs font-semibold mb-5"
              >
                <Sparkles className="w-3.5 h-3.5 text-coral-500" />
                Live MCP Server · 120 Restaurants · 3,000 Dishes
              </motion.div>

              <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight text-indigoGenie-900 leading-tight">
                Your cravings.{" "}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigoGenie-700 to-coral-500">
                  Your AI. Your Genie.
                </span>
              </h1>
              <p className="text-indigoGenie-700/75 text-base mt-3 max-w-lg mx-auto">
                Tell Genie what you love. Let intelligent food ordering do the rest—safely, transparently, and verified via MCP tools.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-9 text-left">
                {EXAMPLE_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    onClick={() => sendMessage(prompt)}
                    className="p-4 rounded-2xl bg-white border border-cream-200 hover:border-coral-500/60 hover:shadow-md transition text-sm font-semibold text-indigoGenie-900 flex items-center justify-between group"
                  >
                    <span>{prompt}</span>
                    <Send className="w-4 h-4 text-coral-500 opacity-60 group-hover:opacity-100 transition shrink-0 ml-2" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-5">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-3xl px-5 py-4 text-sm leading-relaxed shadow-sm ${
                      m.role === "user"
                        ? "bg-indigoGenie-900 text-white rounded-br-md"
                        : "bg-white border border-cream-200 text-indigoGenie-900 rounded-bl-md"
                    }`}
                  >
                    {m.role === "assistant" && m.tool_events && m.tool_events.length > 0 && (
                      <div className="mb-3 space-y-1.5 border-b border-cream-200 pb-3">
                        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-indigoGenie-700/60">
                          <Terminal className="w-3 h-3" /> Real MCP Tool Execution Trace
                        </div>
                        {m.tool_events.map((ev, i) => (
                          <div
                            key={`${ev.tool}-${i}`}
                            className="flex items-center gap-2 text-xs bg-cream-50 px-2.5 py-1.5 rounded-xl border border-cream-200"
                          >
                            {ev.status === "running" ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-indigoGenie-600 shrink-0" />
                            ) : ev.status === "error" ? (
                              <AlertCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            )}
                            <span className="font-mono text-[11px] font-semibold text-indigoGenie-800">
                              {ev.tool}
                            </span>
                            <span className="text-[11px] text-indigoGenie-700/70 truncate">
                              {ev.output_summary || ev.label}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="whitespace-pre-wrap">{m.content || (streaming ? "Thinking..." : "")}</div>

                    {m.role === "assistant" && m.recommended_dishes && m.recommended_dishes.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-cream-200 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {m.recommended_dishes.slice(0, 4).map((d) => (
                          <div
                            key={d.id}
                            className="p-2.5 rounded-xl bg-cream-50 border border-cream-200 flex items-center justify-between text-xs"
                          >
                            <div className="min-w-0 pr-2">
                              <p className="font-semibold truncate">{d.name}</p>
                              <p className="text-[10px] text-indigoGenie-700/60">
                                ₹{d.price} · Spice {d.spice_level}/5
                              </p>
                            </div>
                            <button
                              onClick={async () => {
                                if (!token) return;
                                try {
                                  await api.addToCart(token, d.restaurant_id, d.id, 1);
                                  await refreshCart(token);
                                  notify(`Added ${d.name} to cart.`);
                                } catch (err: any) {
                                  notify(err.message);
                                }
                              }}
                              className="px-2 py-1 rounded-lg bg-coral-500 text-white text-[10px] font-bold shrink-0"
                            >
                              + Add
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              <div ref={endRef} />
            </div>
          )}
        </div>

        {/* INPUT BAR */}
        <div className="p-4 md:px-10 md:pb-6 bg-white/70 backdrop-blur border-t border-cream-200">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="max-w-3xl mx-auto flex items-center gap-2.5 bg-white rounded-2xl border border-cream-200 shadow-sm px-4 py-2 focus-within:ring-2 focus-within:ring-indigoGenie-600/20"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Genie... e.g. 'Order something spicy under ₹300, no peanuts'"
              className="flex-1 bg-transparent text-sm py-2 focus:outline-none text-indigoGenie-900 placeholder:text-indigoGenie-700/40"
            />
            <button
              type="submit"
              disabled={streaming || !input.trim()}
              className="w-10 h-10 rounded-xl bg-coral-500 hover:bg-coral-600 text-white flex items-center justify-center transition disabled:opacity-40"
            >
              {streaming ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </form>
        </div>
      </main>

      {/* RIGHT CART PANEL */}
      <div className="hidden lg:flex">
        <CartPanel
          cart={cart}
          pendingPreview={pendingPreview}
          loading={busyCart}
          onUpdateQty={async (id, qty) => {
            if (!token) return;
            const c = await api.updateCartItem(token, id, qty);
            setCart(c);
            setPendingPreview(null);
          }}
          onRemoveItem={async (id) => {
            if (!token) return;
            const c = await api.removeCartItem(token, id);
            setCart(c);
            setPendingPreview(null);
          }}
          onClearCart={async () => {
            if (!token) return;
            const c = await api.clearCart(token);
            setCart(c);
            setPendingPreview(null);
          }}
          onPreviewOrder={handlePreviewOrder}
          onConfirmOrder={handleConfirmOrder}
        />
      </div>

      {/* MODALS */}
      {showExplore && (
        <ExploreRestaurantsModal
          token={token}
          defaultCity={user.city}
          onClose={() => setShowExplore(false)}
          onAddDish={async (rid, did) => {
            try {
              await api.addToCart(token, rid, did, 1);
              await refreshCart(token);
              setPendingPreview(null);
              notify("Item added to cart!");
            } catch (err: any) {
              notify(err.message);
            }
          }}
        />
      )}

      {showOrders && <OrdersPanel token={token} onClose={() => setShowOrders(false)} />}

      {showProfile && (
        <ProfilePanel
          token={token}
          user={user}
          onUpdated={(u) => {
            setUser(u);
            notify("Preferences updated.");
          }}
          onClose={() => setShowProfile(false)}
        />
      )}

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-full bg-indigoGenie-900 text-white text-xs font-semibold shadow-xl"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
