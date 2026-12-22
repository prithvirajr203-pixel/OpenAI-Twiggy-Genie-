"""Background order status simulator advancing active orders through valid lifecycle transitions."""
import asyncio
import logging
from datetime import datetime, timezone

from backend.app.config import get_settings
from backend.app.database import SessionLocal
from backend.app.models import Order
from backend.app.services.commerce import ORDER_LIFECYCLE, advance_order_status

logger = logging.getLogger("twiggy.simulator")
settings = get_settings()

STATUS_NOTES = {
    "ACCEPTED": "Restaurant accepted your order.",
    "PREPARING": "Chef is freshly preparing your dishes.",
    "OUT_FOR_DELIVERY": "Delivery partner picked up your order and is on the way.",
    "DELIVERED": "Order delivered! Enjoy your meal.",
}


def step_active_orders() -> int:
    db = SessionLocal()
    advanced = 0
    try:
        now = datetime.now(timezone.utc)
        active = (
            db.query(Order)
            .filter(Order.status.in_(ORDER_LIFECYCLE[:-1]))
            .all()
        )
        for order in active:
            updated = order.updated_at
            if updated is None:
                continue
            if updated.tzinfo is None:
                updated = updated.replace(tzinfo=timezone.utc)
            elapsed = (now - updated).total_seconds()
            if elapsed < settings.simulator_step_seconds:
                continue
            idx = ORDER_LIFECYCLE.index(order.status)
            next_status = ORDER_LIFECYCLE[idx + 1]
            if advance_order_status(db, order, next_status, STATUS_NOTES.get(next_status, "")):
                advanced += 1
    except Exception as exc:
        logger.warning("Order simulator step error: %s", exc)
    finally:
        db.close()
    return advanced


async def run_order_simulator(stop_event: asyncio.Event) -> None:
    logger.info("Order simulator started (step=%ss)", settings.simulator_step_seconds)
    while not stop_event.is_set():
        step_active_orders()
        try:
            await asyncio.wait_for(stop_event.wait(), timeout=max(3, settings.simulator_step_seconds // 2))
        except asyncio.TimeoutError:
            continue
    logger.info("Order simulator stopped")
