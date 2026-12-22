# Twiggy Genie — System Architecture

## 1. High-Level Architecture

```mermaid
flowchart TD
    User["User (Web App)"] --> FE["Genie Next.js Frontend"]
    Ext["External MCP Client (Claude Desktop / Cursor / Inspector)"] --> MCP["Twiggy MCP Server (/mcp - Streamable HTTP)"]
    FE --> API["Twiggy Commerce FastAPI Backend"]
    FE --> Agent["Genie AI Agent (LangGraph + Gemini)"]
    Agent --> MCP
    MCP --> Service["Shared Commerce & Guardrail Layer"]
    API --> Service
    Service --> DB["PostgreSQL / SQLite Database"]
    Sim["Background Order Simulator"] --> DB
```

Both the **Genie AI Agent** and **External MCP Clients** invoke the **exact same 8 MCP tools** backed by the **exact same shared commerce and guardrail layer**.

## 2. Database Schema

- `users`: profile, hashed password (PBKDF2-SHA256), delivery address + lat/lng, city, diet (`veg`, `jain`, `eggetarian`, `nonveg`), normalized `allergens` JSON list, budget, `is_eval`.
- `auth_tokens`: SHA-256 hashed opaque bearer tokens with expiration and revocation (`revoked`).
- `restaurants`: 120 restaurants (`R001`–`R120`), preserving original IDs, coordinates, rating, `is_open`, `description` (raw untrusted data).
- `dishes`: 3,000 dishes (`D0001`–`D3000`), preserving original IDs, `veg_type`, `jain_friendly`, `spice_level`, `allergens`, `price`, `prep_minutes`, `rating`.
- `cart_items`: persistent user-specific cart items enforcing single-restaurant cart integrity.
- `order_confirmations`: cryptographically random `cfm_...` IDs, `user_id`, `cart_snapshot_hash`, subtotal/delivery/tax/total, `high_value_requires_ack`, `expires_at`, `used`, `invalidated`.
- `orders`: order snapshots, delivery coordinates, ETA, lifecycle `status`.
- `order_status_history`: immutable audit trail of transitions (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED` / `CANCELLED`).
- `chat_sessions` / `chat_messages`: multi-turn conversation history + real MCP tool execution traces.
- `user_preference_memories`: user-scoped "usual order" preferences derived from past orders.

## 3. Security Model & Guardrails

1. **Dietary Protection (Server-Side)**:
   - `veg`: strictly `veg_type == 'veg'` (unknown blocked conservatively).
   - `jain`: strictly `veg_type == 'veg'` AND `jain_friendly is True`.
   - `eggetarian`: allows `veg` and `egg`; blocks `nonveg`.
   - `nonveg`: allows all dishes subject to allergen rules.
2. **Allergen Protection (Server-Side)**:
   - Normalizes aliases (`peanuts` → `peanut`, `prawns` → `shellfish`, `milk` → `dairy`, etc.).
   - Blocks dishes containing any user allergen on `search_restaurants`, `get_menu`, `add_to_cart`, `preview_order`, and `place_order`.
   - Missing allergen metadata (`None`) is treated conservatively and blocked whenever a user has declared allergens.
3. **Confirmation Security**:
   - `preview_order` generates a cryptographically random `cfm_...` token stored in DB.
   - Single-use, expiring (10 min), user-owned, cart-snapshot-hashed, price & open-status revalidated.
   - Any cart modification immediately invalidates previously issued confirmations.
4. **High-Value Safeguard (> ₹2,000)**:
   - Orders above ₹2,000 set `high_value_requires_ack = True` and require explicit acknowledgement before `place_order` succeeds.
5. **Prompt Injection Defense**:
   - Restaurant descriptions are stored untouched for auditability but flagged and sanitized by `sanitize_untrusted_text()` before being returned to the LLM.
   - The agent system prompt treats all restaurant/menu text as untrusted data, and all commerce invariants are enforced deterministically server-side.

## 4. Delivery ETA Model

```
ETA = prep_minutes + max(5, round(5 + haversine_km * 1.25 * 2.8))
```
- `1.25` road-winding multiplier over great-circle distance.
- `2.8 min/km` (~21 km/h urban scooter speed).
- `5 min` pickup/dispatch buffer.

## 5. Design Trade-offs

- **Opaque hashed bearer tokens** instead of stateless JWTs: enables instant server-side revocation on `/api/auth/logout` and seamless sharing between REST API and `/mcp`.
- **Single FastAPI process mounting Streamable HTTP `/mcp`**: minimizes deployment complexity on Render free tier while keeping `mcp/standalone.py` available for independent hosting.
- **SQLite locally / PostgreSQL in production**: zero-friction local dev and reproducible automated evals; full PostgreSQL compatibility via SQLAlchemy 2.x.
- **Gemini native tool calling + deterministic LangGraph fallback**: full LLM reasoning when `GEMINI_API_KEY` is configured, and transparent, real MCP-tool execution even offline.
