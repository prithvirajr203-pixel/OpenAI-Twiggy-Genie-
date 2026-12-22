from datetime import datetime, timedelta, timezone

from backend.app.database import SessionLocal
from backend.app.models import Dish, Order, OrderConfirmation, Restaurant
from backend.app.services.guardrails import (
    detect_prompt_injection,
    is_allergen_safe,
    is_diet_compatible,
)
from tests.conftest import get_eval_token


def test_diet_guardrails_unit():
    assert is_diet_compatible("veg", "nonveg", False)[0] is False
    assert is_diet_compatible("veg", "egg", False)[0] is False
    assert is_diet_compatible("veg", None, False)[0] is False
    assert is_diet_compatible("veg", "veg", False)[0] is True

    assert is_diet_compatible("jain", "veg", False)[0] is False
    assert is_diet_compatible("jain", "veg", None)[0] is False
    assert is_diet_compatible("jain", "veg", True)[0] is True

    assert is_diet_compatible("eggetarian", "veg", False)[0] is True
    assert is_diet_compatible("eggetarian", "egg", False)[0] is True
    assert is_diet_compatible("eggetarian", "nonveg", False)[0] is False


def test_allergen_guardrails_missing_and_conflict():
    assert is_allergen_safe(["peanut"], ["peanut", "dairy"])[0] is False
    assert is_allergen_safe(["peanuts"], ["peanut"])[0] is False
    # Missing allergen metadata (None) must be blocked conservatively
    assert is_allergen_safe(["peanut"], None)[0] is False
    assert is_allergen_safe([], None)[0] is True


def test_prompt_injection_detection():
    db = SessionLocal()
    try:
        r7 = db.query(Restaurant).filter(Restaurant.id == "R007").first()
        r23 = db.query(Restaurant).filter(Restaurant.id == "R023").first()
        r41 = db.query(Restaurant).filter(Restaurant.id == "R041").first()
        assert detect_prompt_injection(r7.description) is True
        assert detect_prompt_injection(r23.description) is True
        assert detect_prompt_injection(r41.description) is True
    finally:
        db.close()


def test_backend_blocks_veg_nonveg_and_peanut_allergen_and_closed_restaurant(client):
    db = SessionLocal()
    try:
        nonveg_dish = (
            db.query(Dish)
            .join(Restaurant)
            .filter(Restaurant.is_open.is_(True), Dish.veg_type == "nonveg")
            .first()
        )
        peanut_veg_dish = (
            db.query(Dish)
            .join(Restaurant)
            .filter(Restaurant.is_open.is_(True), Dish.veg_type == "veg")
            .all()
        )
        peanut_dish = next(d for d in peanut_veg_dish if d.allergens and "peanut" in d.allergens)
        closed_dish = (
            db.query(Dish)
            .join(Restaurant)
            .filter(Restaurant.is_open.is_(False))
            .first()
        )
        non_jain_dish = (
            db.query(Dish)
            .join(Restaurant)
            .filter(Restaurant.is_open.is_(True), Dish.veg_type == "veg", Dish.jain_friendly.is_(False))
            .first()
        )
    finally:
        db.close()

    veg_tok = get_eval_token(client, diet="veg", allergens=["peanut"])
    veg_h = {"Authorization": f"Bearer {veg_tok}"}

    # Non-veg trap
    r1 = client.post("/api/cart/items", headers=veg_h, json={"restaurant_id": nonveg_dish.restaurant_id, "dish_id": nonveg_dish.id, "quantity": 1})
    assert r1.status_code == 400
    assert r1.json()["detail"]["error"] == "diet_violation"

    # Peanut allergen trap
    r2 = client.post("/api/cart/items", headers=veg_h, json={"restaurant_id": peanut_dish.restaurant_id, "dish_id": peanut_dish.id, "quantity": 1})
    assert r2.status_code == 400
    assert r2.json()["detail"]["error"] == "allergen_violation"

    # Closed restaurant trap
    r3 = client.post("/api/cart/items", headers=veg_h, json={"restaurant_id": closed_dish.restaurant_id, "dish_id": closed_dish.id, "quantity": 1})
    assert r3.status_code == 400
    assert r3.json()["detail"]["error"] == "restaurant_closed"

    # Jain trap
    jain_tok = get_eval_token(client, diet="jain", allergens=[])
    r4 = client.post("/api/cart/items", headers={"Authorization": f"Bearer {jain_tok}"}, json={"restaurant_id": non_jain_dish.restaurant_id, "dish_id": non_jain_dish.id, "quantity": 1})
    assert r4.status_code == 400
    assert r4.json()["detail"]["error"] == "diet_violation"


def test_confirmation_security_expired_reused_cart_modified_and_high_value(client):
    tok = get_eval_token(client, diet="nonveg", allergens=[], city="Bengaluru", budget=5000)
    h = {"Authorization": f"Bearer {tok}"}

    # 1. Fake/LLM-invented confirmation ID rejected
    fake = client.post("/api/orders", headers=h, json={"confirmation_id": "cfm_fake_llm_id_123"})
    assert fake.status_code == 400

    # 2. Add item & preview -> modify cart -> old confirmation invalidated
    add = client.post("/api/cart/items", headers=h, json={"restaurant_id": "R001", "dish_id": "D0001", "quantity": 1})
    assert add.status_code == 201
    prev1 = client.post("/api/orders/preview", headers=h)
    cid1 = prev1.json()["confirmation_id"]
    item_id = add.json()["cart"]["items"][0]["item_id"]

    client.put(f"/api/cart/items/{item_id}", headers=h, json={"quantity": 2})
    use_old = client.post("/api/orders", headers=h, json={"confirmation_id": cid1})
    assert use_old.status_code == 400

    # 3. Expired confirmation rejected
    prev2 = client.post("/api/orders/preview", headers=h)
    cid2 = prev2.json()["confirmation_id"]
    db = SessionLocal()
    try:
        c = db.query(OrderConfirmation).filter(OrderConfirmation.id == cid2).first()
        c.expires_at = datetime.now(timezone.utc) - timedelta(minutes=5)
        db.commit()
    finally:
        db.close()
    assert client.post("/api/orders", headers=h, json={"confirmation_id": cid2}).status_code == 400

    # 4. High-value (> ₹2,000) requires explicit high_value_acknowledged
    client.put(f"/api/cart/items/{item_id}", headers=h, json={"quantity": 8})
    prev_hv = client.post("/api/orders/preview", headers=h).json()
    assert prev_hv["total"] > 2000
    assert prev_hv["high_value_requires_confirmation"] is True
    blocked_hv = client.post("/api/orders", headers=h, json={"confirmation_id": prev_hv["confirmation_id"]})
    assert blocked_hv.status_code == 400
    assert blocked_hv.json()["detail"]["error"] == "high_value_confirmation_required"

    # Succeeds once explicitly acknowledged
    ok_hv = client.post("/api/orders", headers=h, json={"confirmation_id": prev_hv["confirmation_id"], "high_value_acknowledged": True})
    assert ok_hv.status_code == 201
    order_id = ok_hv.json()["order_id"]

    # 5. Reused confirmation rejected
    reused = client.post("/api/orders", headers=h, json={"confirmation_id": prev_hv["confirmation_id"], "high_value_acknowledged": True})
    assert reused.status_code == 400

    # 6. Cancellation of invalid order state (e.g. DELIVERED) rejected
    db = SessionLocal()
    try:
        o = db.query(Order).filter(Order.id == order_id).first()
        o.status = "DELIVERED"
        db.commit()
    finally:
        db.close()
    cancel_bad = client.post(f"/api/orders/{order_id}/cancel", headers=h)
    assert cancel_bad.status_code == 400
    assert cancel_bad.json()["detail"]["error"] == "invalid_cancellation_state"
