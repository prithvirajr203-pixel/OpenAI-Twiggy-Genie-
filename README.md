# Twiggy Genie

**Your Intelligent Food Ordering Agent.**  
Built for **India AI Open — Round 2 | AI Engineer Build Challenge**.

Twiggy Genie is a full-stack, AI-powered food ordering platform operating across 6 Indian cities (**Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune**) with a real commerce backend, a remote **Streamable HTTP MCP server** (`/mcp`), a **LangGraph + Gemini** AI agent, deterministic security guardrails, live order tracking, and a Next.js web interface.

---

## Features

- **Real Dataset**: Seeds all **120 restaurants** (`R001`–`R120`) and **3,000 dishes** (`D0001`–`D3000`) preserving exact IDs and original fields.
- **Authentication & Isolation (M1)**: Signup, login, logout, PBKDF2-SHA256 password hashing, SHA-256 hashed bearer tokens, user-specific carts/orders/preferences.
- **Exact Automated Test Contract**: `POST /api/eval/token` accepts `{diet, allergens, city, budget}` and returns `{token}`.
- **Commerce API (M2)**: Restaurant discovery & search with Haversine ETA model, menus, persistent carts, order previews, order lifecycle simulator (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`), cancellation, and SSE live tracking.
- **Remote MCP Server (M3)**: Official MCP Python SDK (`mcp 2.x`) over **Streamable HTTP** at `/mcp` with Bearer auth exposing **exactly 8 tools**:
  1. `search_restaurants`
  2. `get_menu`
  3. `add_to_cart`
  4. `view_cart`
  5. `preview_order`
  6. `place_order`
  7. `track_order`
  8. `cancel_order`
- **Genie AI Agent (M4)**: LangGraph orchestration + Gemini native tool calling (with real MCP-backed deterministic fallback when `GEMINI_API_KEY` is unset). Streams responses and real MCP tool execution traces over SSE.
- **Security Guardrails (M5)**: Server-side diet (`veg`/`jain`/`eggetarian`/`nonveg`), allergen (including missing metadata & aliases), closed-restaurant, confirmation ID (single-use/expiring/snapshot/ownership), ₹2,000 high-value safeguard, and prompt-injection defense.
- **Evaluation Harness (M6)**: `scripts/run_evals.py` evaluates all **40 official intents** end-to-end and outputs `evals/results.json`, `evals/results.csv`, and `evals/REPORT.md`.

---

## Quick Start (Local Development)

### 1. Prerequisites
- Python 3.11+
- Node.js 20+
- Optional: Docker Desktop (for PostgreSQL)

### 2. Environment Variables
```bash
cp .env.example .env
# Edit .env and set GEMINI_API_KEY for full Gemini LLM reasoning
```

### 3. Backend & MCP Server
```bash
python -m venv .venv
.venv\Scripts\activate      # Windows
# source .venv/bin/activate # macOS/Linux

pip install -r backend/requirements.txt
python scripts/seed_db.py
uvicorn backend.app.main:app --reload --port 8000
```
- API Docs: `http://localhost:8000/docs`
- Health: `http://localhost:8000/health`
- Remote MCP endpoint: `http://localhost:8000/mcp`
- Demo account: `demo@twiggy.ai` / `TwiggyDemo123!`

### 4. Frontend (Next.js)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000`.

---

## Connecting External MCP Clients

### Obtain an evaluation bearer token
```bash
curl -X POST http://localhost:8000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanuts"],"city":"Bengaluru","budget":500}'
```

### MCP Inspector
- Transport: **Streamable HTTP**
- URL: `http://localhost:8000/mcp` (or your deployed `https://<your-render-url>/mcp`)
- Header: `Authorization: Bearer <token>`

### Claude Desktop / Cursor config example
```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "https://<your-backend-host>/mcp",
      "headers": {
        "Authorization": "Bearer <your-token>"
      }
    }
  }
}
```

---

## Testing & Evaluation

```bash
# Run pytest suite (auth, isolation, commerce, guardrails, MCP)
pytest -v

# Run all 40 official intents end-to-end
python scripts/run_evals.py
python scripts/eval_report.py
```

Outputs are saved to:
- `evals/results.json`
- `evals/results.csv`
- `evals/REPORT.md`

---

## Deployment

- **Backend + MCP**: Deploy via `render.yaml` (Render Web Service + PostgreSQL). Set `GEMINI_API_KEY` and `CORS_ORIGINS` (your Vercel frontend URL).
- **Frontend**: Deploy `frontend/` to Vercel and set `NEXT_PUBLIC_API_URL=https://<your-render-url>`.

---

## Known Limitations

- The default local database is SQLite for zero-config development; production uses PostgreSQL via `DATABASE_URL`.
- When `GEMINI_API_KEY` is not set, the Genie agent falls back to a deterministic LangGraph router that still calls the exact same real MCP tools.
- The 8 prompt-injected restaurant descriptions are preserved verbatim in the database and flagged/sanitized before reaching the LLM.
