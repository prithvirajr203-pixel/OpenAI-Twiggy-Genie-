import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.app.config import get_settings
from backend.app.database import Base, SessionLocal, engine
from backend.app.mcp_server import build_mcp_asgi_app, mcp_server
from backend.app.models import Restaurant
from backend.app.routers import auth, cart, chat, orders, restaurants
from backend.app.services.simulator import run_order_simulator

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("twiggy.api")
settings = get_settings()

# Build MCP Streamable HTTP app once so its session manager runs in lifespan
mcp_asgi_app = build_mcp_asgi_app()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    # Auto-seed once on empty database
    db = SessionLocal()
    try:
        if db.query(Restaurant).count() == 0:
            logger.info("Empty database detected — seeding official Twiggy Genie dataset...")
            from scripts.seed_db import seed
            summary = seed()
            logger.info("Seeded %s restaurants and %s dishes.", summary["restaurants"], summary["dishes"])
    except Exception as exc:
        logger.warning("Auto-seed skipped or failed: %s", exc)
    finally:
        db.close()

    stop_event = asyncio.Event()
    sim_task = None
    if settings.simulator_enabled:
        sim_task = asyncio.create_task(run_order_simulator(stop_event))

    async with mcp_server.session_manager.run():
        yield

    stop_event.set()
    if sim_task:
        try:
            await asyncio.wait_for(sim_task, timeout=2.0)
        except Exception:
            sim_task.cancel()


app = FastAPI(
    title="Twiggy Genie API",
    description="AI-powered food ordering platform & remote MCP server (India AI Open Round 2)",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(restaurants.router)
app.include_router(cart.router)
app.include_router(orders.router)
app.include_router(chat.router)


@app.get("/health", tags=["system"])
def health():
    db = SessionLocal()
    try:
        rest_count = db.query(Restaurant).count()
    finally:
        db.close()
    return {
        "status": "ok",
        "service": "twiggy-genie",
        "restaurants_loaded": rest_count,
        "mcp_endpoint": "/mcp",
        "gemini_configured": bool(settings.gemini_api_key and not settings.gemini_api_key.startswith("your-")),
    }


@app.get("/", tags=["system"])
def root():
    return {
        "name": "Twiggy Genie",
        "tagline": "Your Intelligent Food Ordering Agent.",
        "docs": "/docs",
        "health": "/health",
        "mcp_endpoint": "/mcp",
        "eval_token_endpoint": "/api/eval/token",
    }


# Mount remote Streamable HTTP MCP server at root-level /mcp
# FastMCP's streamable_http_app() registers its handler at "/mcp" internally.
app.mount("/", mcp_asgi_app)
