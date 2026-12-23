"use client";

import { useEffect, useRef, useState } from "react";
import {
  Sparkles,
  X,
  Send,
  Loader2,
  Terminal,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertCircle,
  Plus,
  RotateCcw,
} from "lucide-react";
import {
  api,
  API_URL,
  CartState,
  ChatMessageItem,
  OrderPreview,
  ToolEvent,
} from "@/lib/api";

const GENIE_PROMPTS = [
  "Find spicy vegetarian food under ₹300.",
  "Recommend Jain-friendly restaurants.",
  "Find chicken biryani near me.",
  "Suggest vegan food without peanuts.",
  "Add two vegetarian dishes to my cart.",
];

interface GenieAssistantProps {
  open: boolean;
  token: string;
  userCity: string;
  userLat?: number | null;
  userLng?: number | null;
  onClose: () => void;
  onCartSynced: (cart: CartState) => void;
  onPreviewReceived: (preview: OrderPreview) => void;
  onOpenCart: () => void;
  onNotify: (msg: string) => void;
}

export function GenieAssistant({
  open,
  token,
  userCity,
  userLat,
  userLng,
  onClose,
  onCartSynced,
  onPreviewReceived,
  onOpenCart,
  onNotify,
}: GenieAssistantProps) {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [expandedTraces, setExpandedTraces] = useState<Record<string, boolean>>({});
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, streaming, open]);

  const toggleTrace = (msgId: string) => {
    setExpandedTraces((prev) => ({ ...prev, [msgId]: !prev[msgId] }));
  };

  const sendMessage = async (textOverride?: string) => {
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
        body: JSON.stringify({
          session_id: sessionId,
          message: text,
          city: userCity,
          delivery_lat: userLat ?? undefined,
          delivery_lng: userLng ?? undefined,
        }),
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
                          {
                            tool: data.tool,
                            label: data.label,
                            input: data.input,
                            status: "running",
                          },
                        ],
                      }
                    : m
                )
              );
            } else if (currentEvent === "tool_result") {
              if (data.cart) {
                onCartSynced(data.cart);
              } else if (data.tool === "add_to_cart" && data.status === "success") {
                api.getCart(token).then(onCartSynced).catch(() => {});
              }
              setMessages((prev) =>
                prev.map((m) => {
                  if (m.id !== botId) return m;
                  const evs: ToolEvent[] = [...(m.tool_events || [])];
                  const idx = evs.findIndex(
                    (e) => e.tool === data.tool && e.status === "running"
                  );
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
              if (data.cart) {
                onCartSynced(data.cart);
              }
              if (data.pending_confirmation) {
                onPreviewReceived(data.pending_confirmation);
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
      const freshCart = await api.getCart(token);
      onCartSynced(freshCart);
    } catch (err: any) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === botId
            ? { ...m, content: err.message || "Unable to reach Twiggy Genie." }
            : m
        )
      );
    } finally {
      setStreaming(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] sm:w-[440px] h-[min(660px,calc(100vh-5rem))] bg-white rounded-3xl shadow-2xl border border-cream-200 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 bg-charcoal-900 text-white flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-brand-500 flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <div>
            <h2 className="font-extrabold text-sm leading-tight">Twiggy Genie AI</h2>
            <p className="text-[11px] text-white/70">LangGraph + Live MCP Tools</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => {
              setSessionId(null);
              setMessages([]);
            }}
            className="p-2 rounded-xl hover:bg-white/10 text-white/80"
            title="New conversation"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-white/10 text-white/80"
            aria-label="Close Genie AI"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-cream-50">
        {messages.length === 0 ? (
          <div className="space-y-4 py-2">
            <div className="bg-white rounded-2xl p-4 border border-cream-200 shadow-sm">
              <p className="text-sm font-extrabold text-charcoal-900">
                Hi! I&apos;m Twiggy Genie. Tell me what you&apos;re craving today!
              </p>
              <p className="text-xs text-charcoal-500 mt-1">
                I search real menus, enforce your dietary and allergen guardrails, and preview orders before placement.
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-charcoal-500 px-1">
                Try asking
              </p>
              {GENIE_PROMPTS.map((p) => (
                <button
                  key={p}
                  onClick={() => sendMessage(p)}
                  className="w-full text-left px-3.5 py-2.5 rounded-xl bg-white border border-cream-200 hover:border-brand-500 text-xs font-bold text-charcoal-800 flex items-center justify-between transition"
                >
                  <span>{p}</span>
                  <Send className="w-3.5 h-3.5 text-brand-500 shrink-0 ml-2" />
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => {
            const traceOpen = !!expandedTraces[m.id];
            const toolCount = m.tool_events?.length || 0;
            return (
              <div
                key={m.id}
                className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-4 py-3 text-xs leading-relaxed shadow-sm ${
                    m.role === "user"
                      ? "bg-charcoal-900 text-white rounded-br-sm"
                      : "bg-white border border-cream-200 text-charcoal-900 rounded-bl-sm"
                  }`}
                >
                  {/* Expandable Real MCP Execution Trace */}
                  {m.role === "assistant" && toolCount > 0 && (
                    <div className="mb-2.5 pb-2 border-b border-cream-200">
                      <button
                        type="button"
                        onClick={() => toggleTrace(m.id)}
                        className="w-full flex items-center justify-between text-[11px] font-bold text-charcoal-700 hover:text-brand-600"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Terminal className="w-3.5 h-3.5 text-brand-500" />
                          MCP Activity ({toolCount} tool call{toolCount > 1 ? "s" : ""})
                        </span>
                        {traceOpen ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>

                      {traceOpen && (
                        <div className="mt-2 space-y-1.5">
                          {m.tool_events!.map((ev, idx) => (
                            <div
                              key={`${ev.tool}-${idx}`}
                              className="p-2 rounded-xl bg-cream-50 border border-cream-200 text-[11px] space-y-0.5"
                            >
                              <div className="flex items-center gap-1.5 font-mono font-bold">
                                {ev.status === "running" ? (
                                  <Loader2 className="w-3 h-3 animate-spin text-brand-500" />
                                ) : ev.status === "error" ? (
                                  <AlertCircle className="w-3 h-3 text-red-600" />
                                ) : (
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                )}
                                <span>{ev.tool}</span>
                              </div>
                              <p className="text-charcoal-600">
                                {ev.output_summary || ev.label}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="whitespace-pre-wrap">
                    {m.content || (streaming ? "Thinking..." : "")}
                  </div>

                  {/* Clickable Dish Cards using real restaurant_id & dish_id */}
                  {m.role === "assistant" &&
                    m.recommended_dishes &&
                    m.recommended_dishes.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-cream-200 space-y-1.5">
                        {m.recommended_dishes.slice(0, 4).map((d) => (
                          <div
                            key={d.id}
                            className="p-2 rounded-xl bg-cream-50 border border-cream-200 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <p className="font-bold text-charcoal-900 truncate">{d.name}</p>
                              <p className="text-[10px] text-charcoal-500">
                                ₹{d.price} · Spice {d.spice_level}/5 · {d.restaurant_id}
                              </p>
                            </div>
                            <button
                              onClick={async () => {
                                try {
                                  const res = await api.addToCart(
                                    token,
                                    d.restaurant_id,
                                    d.id,
                                    1
                                  );
                                  if (res.cart) onCartSynced(res.cart);
                                  onNotify(`Added ${d.name} to cart.`);
                                } catch (err: any) {
                                  onNotify(err.message);
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-[10px] font-bold shrink-0 inline-flex items-center gap-0.5"
                            >
                              <Plus className="w-3 h-3" /> Add
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                  {m.role === "assistant" && m.pending_confirmation && (
                    <button
                      onClick={onOpenCart}
                      className="mt-3 w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition"
                    >
                      Open Checkout Preview (₹{m.pending_confirmation.total})
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="p-3 bg-white border-t border-cream-200 flex items-center gap-2 shrink-0"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask Genie... e.g. 'Find spicy veg food under ₹300'"
          className="flex-1 bg-cream-100 border border-cream-200 rounded-xl px-3.5 py-2.5 text-xs text-charcoal-900 placeholder:text-charcoal-500 focus:outline-none focus:bg-white focus:ring-2 focus:ring-brand-500/25"
        />
        <button
          type="submit"
          disabled={streaming || !input.trim()}
          className="w-10 h-10 rounded-xl bg-brand-500 hover:bg-brand-600 text-white flex items-center justify-center transition disabled:opacity-40 shrink-0"
        >
          {streaming ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        </button>
      </form>
    </div>
  );
}
