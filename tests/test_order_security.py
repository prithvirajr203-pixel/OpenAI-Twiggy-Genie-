"""Integration tests for high-value (> ₹2,000) safeguard, MCP failure consistency, and duplicate prevention."""
import json
from datetime import datetime, timedelta, timezone

from backend.app.database import SessionLocal
from backend.app.models import Order, OrderConfirmation
from tests.conftest import get_eval_token


def _parse_sse(raw_text: str):
    events = []
    cur_event = "message"
    for line in raw_text.splitlines():
        if line.startswith("event:"):
            cur_event = line[6:].strip()
        elif line.startswith("data:"):
            payload = line[5:].strip()
            if payload:
                events.append((cur_event, json.loads(payload)))
    return events


def _chat(client, token: str, message: str):
    resp = client.post(
        "/api/chat/stream",
        headers={"Authorization": f"Bearer {token}"},
        json={"message": message},
    )
    assert resp.status_code == 200, resp.text
    events = _parse_sse(resp.text)
    done = next(data for ev, data in events if ev == "done")
    reply = "".join(data["text"] for ev, data in events if ev == "token")
    return reply, done


def _seed_high_value_cart(client, token: str):
    h = {"Authorization": f"Bearer {token}"}
    # D0005 at R001 is Idli Sambar (veg, ₹286) x 10 = ₹2,860 + delivery + tax > ₹2,000
    r = client.post("/api/cart/items", headers=h, json={"restaurant_id": "R001", "dish_id": "D0005", "quantity": 10})
    assert r.status_code == 201
    prev = client.post("/api/orders/preview", headers=h).json()
    assert prev["total"] > 2000
    assert prev["high_value_requires_confirmation"] is True
    return prev


def test_high_value_order_blocked_and_agent_never_claims_success(client):
    tok = get_eval_token(client, diet="veg", allergens=[], city="Bengaluru", budget=5000)
    h = {"Authorization": f"Bearer {tok}"}
    _seed_high_value_cart(client, tok)

    # Normal confirmation must NOT bypass ₹2,000 safeguard
    reply, done = _chat(client, tok, "Yes, place the order")
    assert "blocked" in reply.lower() or "2,000" in reply
    assert "ORD-" not in reply
    assert "status: **placed**" not in reply.lower()

    # Tool trace must show error and zero orders in DB
    place_evs = [e for e in done["tool_events"] if e["tool"] == "place_order"]
    assert len(place_evs) == 1
    assert place_evs[0]["status"] == "error"
    assert client.get("/api/orders", headers=h).json()["count"] == 0


def test_missing_high_value_acknowledgement_rejected_by_api_and_agent(client):
    tok = get_eval_token(client, diet="veg", allergens=[], city="Bengaluru", budget=5000)
    h = {"Authorization": f"Bearer {tok}"}
    prev = _seed_high_value_cart(client, tok)

    # Direct API without high_value_acknowledged=True must fail
    res = client.post("/api/orders", headers=h, json={"confirmation_id": prev["confirmation_id"]})
    assert res.status_code == 400
    assert res.json()["detail"]["error"] == "high_value_confirmation_required"
    assert client.get("/api/orders", headers=h).json()["count"] == 0


def test_expired_confirmation_on_high_value_ack_rejected(client):
    tok = get_eval_token(client, diet="veg", allergens=[], city="Bengaluru", budget=5000)
    h = {"Authorization": f"Bearer {tok}"}
    prev = _seed_high_value_cart(client, tok)

    db = SessionLocal()
    try:
        conf = db.query(OrderConfirmation).filter(OrderConfirmation.id == prev["confirmation_id"]).first()
        conf.expires_at = datetime.now(timezone.utc) - timedelta(minutes=3)
        db.commit()
    finally:
        db.close()

    reply, done = _chat(client, tok, "Yes, confirm high-value order over ₹2,000")
    assert "failed" in reply.lower() or "expired" in reply.lower()
    assert "ORD-" not in reply
    assert client.get("/api/orders", headers=h).json()["count"] == 0


def test_valid_high_value_ack_places_order_and_prevents_duplicates(client):
    tok = get_eval_token(client, diet="veg", allergens=[], city="Bengaluru", budget=5000)
    h = {"Authorization": f"Bearer {tok}"}
    prev = _seed_high_value_cart(client, tok)

    reply, done = _chat(client, tok, "Yes, confirm high-value order over ₹2,000")
    assert "ORD-" in reply
    assert "PLACED" in reply

    orders = client.get("/api/orders", headers=h).json()
    assert orders["count"] == 1
    order_id = orders["orders"][0]["order_id"]
    assert order_id in reply

    # Duplicate placement with same confirmation ID must fail and create 0 extra orders
    dup = client.post(
        "/api/orders",
        headers=h,
        json={"confirmation_id": prev["confirmation_id"], "high_value_acknowledged": True},
    )
    assert dup.status_code == 400
    assert dup.json()["detail"]["error"] == "confirmation_reused"
    assert client.get("/api/orders", headers=h).json()["count"] == 1

    # Retrying via chat must also not create a duplicate order
    reply2, _ = _chat(client, tok, "Yes, confirm high-value order over ₹2,000")
    assert client.get("/api/orders", headers=h).json()["count"] == 1


def test_normal_order_below_2000_succeeds_with_standard_confirmation(client):
    tok = get_eval_token(client, diet="veg", allergens=[], city="Bengaluru", budget=1000)
    h = {"Authorization": f"Bearer {tok}"}

    # D0005 at R001 is ₹286 (total with delivery+tax < ₹2,000)
    assert client.post("/api/cart/items", headers=h, json={"restaurant_id": "R001", "dish_id": "D0005", "quantity": 1}).status_code == 201
    prev = client.post("/api/orders/preview", headers=h).json()
    assert prev["total"] < 2000
    assert prev["high_value_requires_confirmation"] is False

    reply, done = _chat(client, tok, "Yes, place the order")
    assert "ORD-" in reply
    assert "PLACED" in reply
    assert client.get("/api/orders", headers=h).json()["count"] == 1
