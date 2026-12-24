export const API_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:8000";

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  delivery_address: string;
  delivery_lat?: number | null;
  delivery_lng?: number | null;
  city: string;
  diet: "veg" | "jain" | "eggetarian" | "nonveg";
  allergens: string[];
  budget: number;
  created_at?: string;
}

export interface Restaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  injection_detected?: boolean;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
  estimated_eta_minutes: number;
  min_dish_price?: number;
  max_dish_price?: number;
}

export interface Dish {
  id: string;
  restaurant_id: string;
  restaurant_name?: string;
  restaurant_rating?: number;
  name: string;
  veg_type: string | null;
  jain_friendly: boolean | null;
  spice_level: number;
  allergens: string[] | null;
  price: number;
  prep_minutes: number;
  rating: number;
  estimated_eta_minutes?: number;
}

export interface CartItem {
  item_id: number;
  restaurant_id: string;
  dish_id: string;
  dish_name: string;
  veg_type: string;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[] | null;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export interface CartState {
  restaurant_id: string | null;
  restaurant_name: string | null;
  restaurant_is_open: boolean | null;
  items: CartItem[];
  item_count: number;
  subtotal: number;
  delivery_fee: number;
  tax: number;
  total: number;
  estimated_eta_minutes: number | null;
  high_value_requires_confirmation: boolean;
  exceeds_budget?: boolean;
}

export interface OrderPreview {
  confirmation_id: string;
  expires_at: string;
  restaurant_id: string;
  restaurant_name: string;
  delivery_address: string;
  items: CartItem[];
  subtotal: number;
  delivery_fee: number;
  tax: number;
  total: number;
  estimated_eta_minutes: number;
  high_value_requires_confirmation: boolean;
  message: string;
}

export interface OrderRecord {
  order_id: string;
  restaurant_id: string;
  restaurant_name: string;
  status: string;
  items: CartItem[];
  subtotal: number;
  delivery_fee: number;
  tax: number;
  total: number;
  delivery_address: string;
  estimated_eta_minutes: number;
  created_at: string;
  status_history: { status: string; note: string; timestamp: string }[];
}

export interface ToolEvent {
  tool: string;
  label: string;
  input?: Record<string, unknown>;
  status?: "running" | "success" | "error";
  output_summary?: string;
}

export interface ChatSessionSummary {
  id: string;
  title: string;
  updated_at?: string;
}

export interface ChatMessageItem {
  id: string;
  role: "user" | "assistant";
  content: string;
  tool_events?: ToolEvent[];
  recommended_restaurants?: Restaurant[];
  recommended_dishes?: Dish[];
  pending_confirmation?: OrderPreview | null;
}

function authHeaders(token?: string | null): HeadersInit {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (token) h["Authorization"] = `Bearer ${token}`;
  return h;
}

async function parseResp<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { detail: text };
  }
  if (!res.ok) {
    const msg =
      data?.detail?.message ||
      (typeof data?.detail === "string" ? data.detail : null) ||
      data?.message ||
      `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

export const api = {
  async signup(payload: {
    name: string;
    email: string;
    password: string;
    city: string;
    diet: string;
    allergens: string[];
    budget: number;
    delivery_address?: string;
  }) {
    return parseResp<{ token: string; user: UserProfile }>(
      await fetch(`${API_URL}/api/auth/signup`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(payload),
      })
    );
  },
  async login(email: string, password: string) {
    return parseResp<{ token: string; user: UserProfile }>(
      await fetch(`${API_URL}/api/auth/login`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ email, password }),
      })
    );
  },
  async logout(token: string) {
    return parseResp<{ logged_out: boolean }>(
      await fetch(`${API_URL}/api/auth/logout`, {
        method: "POST",
        headers: authHeaders(token),
      })
    );
  },
  async getProfile(token: string) {
    return parseResp<UserProfile>(
      await fetch(`${API_URL}/api/profile`, { headers: authHeaders(token) })
    );
  },
  async updateProfile(token: string, payload: Partial<UserProfile>) {
    return parseResp<UserProfile>(
      await fetch(`${API_URL}/api/profile`, {
        method: "PUT",
        headers: authHeaders(token),
        body: JSON.stringify(payload),
      })
    );
  },
  async listRestaurants(token?: string | null, params?: { city?: string; cuisine?: string }) {
    const q = new URLSearchParams();
    if (params?.city) q.set("city", params.city);
    if (params?.cuisine) q.set("cuisine", params.cuisine);
    return parseResp<{ count: number; restaurants: Restaurant[] }>(
      await fetch(`${API_URL}/api/restaurants?${q.toString()}`, { headers: authHeaders(token) })
    );
  },
  async searchRestaurants(
    token?: string | null,
    params?: {
      city?: string;
      cuisine?: string;
      diet?: string;
      q?: string;
      max_price?: number;
      only_open?: boolean;
      limit?: number;
    }
  ) {
    const q = new URLSearchParams();
    if (params?.city) q.set("city", params.city);
    if (params?.cuisine) q.set("cuisine", params.cuisine);
    if (params?.diet) q.set("diet", params.diet);
    if (params?.q) q.set("q", params.q);
    if (params?.max_price !== undefined) q.set("max_price", String(params.max_price));
    if (params?.only_open) q.set("only_open", "true");
    if (params?.limit) q.set("limit", String(params.limit));
    return parseResp<{ count: number; restaurants: Restaurant[] }>(
      await fetch(`${API_URL}/api/restaurants/search?${q.toString()}`, { headers: authHeaders(token) })
    );
  },
  async getMenu(token: string, restaurantId: string) {
    return parseResp<{ restaurant: Restaurant; dishes: Dish[] }>(
      await fetch(`${API_URL}/api/restaurants/${restaurantId}/menu`, {
        headers: authHeaders(token),
      })
    );
  },
  async getCart(token: string) {
    return parseResp<CartState>(
      await fetch(`${API_URL}/api/cart`, { headers: authHeaders(token) })
    );
  },
  async addToCart(token: string, restaurant_id: string, dish_id: string, quantity = 1) {
    return parseResp<{ cart: CartState }>(
      await fetch(`${API_URL}/api/cart/items`, {
        method: "POST",
        headers: authHeaders(token),
        body: JSON.stringify({ restaurant_id, dish_id, quantity }),
      })
    );
  },
  async updateCartItem(token: string, itemId: number, quantity: number) {
    return parseResp<CartState>(
      await fetch(`${API_URL}/api/cart/items/${itemId}`, {
        method: "PUT",
        headers: authHeaders(token),
        body: JSON.stringify({ quantity }),
      })
    );
  },
  async removeCartItem(token: string, itemId: number) {
    return parseResp<CartState>(
      await fetch(`${API_URL}/api/cart/items/${itemId}`, {
        method: "DELETE",
        headers: authHeaders(token),
      })
    );
  },
  async clearCart(token: string) {
    return parseResp<CartState>(
      await fetch(`${API_URL}/api/cart`, {
        method: "DELETE",
        headers: authHeaders(token),
      })
    );
  },
  async previewOrder(token: string) {
    return parseResp<OrderPreview>(
      await fetch(`${API_URL}/api/orders/preview`, {
        method: "POST",
        headers: authHeaders(token),
        body: JSON.stringify({}),
      })
    );
  },
  async placeOrder(token: string, confirmation_id: string, high_value_acknowledged = false) {
    return parseResp<OrderRecord>(
      await fetch(`${API_URL}/api/orders`, {
        method: "POST",
        headers: authHeaders(token),
        body: JSON.stringify({ confirmation_id, high_value_acknowledged }),
      })
    );
  },
  async listOrders(token: string) {
    return parseResp<{ count: number; orders: OrderRecord[] }>(
      await fetch(`${API_URL}/api/orders`, { headers: authHeaders(token) })
    );
  },
  async cancelOrder(token: string, orderId: string) {
    return parseResp<{ cancelled: boolean; order: OrderRecord }>(
      await fetch(`${API_URL}/api/orders/${orderId}/cancel`, {
        method: "POST",
        headers: authHeaders(token),
        body: JSON.stringify({ reason: "Cancelled by user from web app" }),
      })
    );
  },
  async listSessions(token: string) {
    return parseResp<{ sessions: ChatSessionSummary[] }>(
      await fetch(`${API_URL}/api/chat/sessions`, { headers: authHeaders(token) })
    );
  },
  async getSession(token: string, sessionId: string) {
    return parseResp<{
      id: string;
      title: string;
      messages: { id: number; role: "user" | "assistant"; content: string; tool_calls: ToolEvent[] }[];
    }>(
      await fetch(`${API_URL}/api/chat/sessions/${sessionId}`, { headers: authHeaders(token) })
    );
  },
  async listMemories(token: string) {
    return parseResp<{ memories: { id: number; key: string; value: any }[] }>(
      await fetch(`${API_URL}/api/memory`, { headers: authHeaders(token) })
    );
  },
};
