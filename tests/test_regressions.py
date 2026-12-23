"""Regression tests for strict dietary/price enforcement, cart sync, and order confirmation."""
from backend.app.database import SessionLocal
from backend.app.mcp_server import call_tool_for_user
from backend.app.models import Dish, Order, Restaurant, User
from backend.app.security import resolve_user_from_token
from backend.app.services.agent import run_genie_agent
from backend.app.services.guardrails import is_diet_compatible
from tests.conftest import get_eval_token


def test_vegan_diet_enforcement():
    # Allowed only if veg AND allergen metadata present AND no dairy/egg/shellfish
    assert is_diet_compatible("vegan", "veg", False, [])[0] is True
    assert is_diet_compatible("vegan", "veg", True, ["gluten", "soy"])[0] is True
    assert is_diet_compatible("vegan", "veg", False, ["dairy"])[0] is False
    assert is_diet_compatible("vegan", "veg", False, ["egg"])[0] is False
    assert is_diet_compatible("vegan", "veg", False, None)[0] is False
    assert is_diet_compatible("vegan", "egg", False, [])[0] is False
    assert is_diet_compatible("vegan", "nonveg", False, [])[0] is False


def test_find_spicy_vegetarian_under_300_regression(client):
    """A: Find spicy vegetarian food under ₹300 -> veg only, < ₹300, prioritizes spice 4/5 or 5/5."""
    tok = get_eval_token(client, diet="nonveg", allergens=[], city="Bengaluru", budget=1000)
    db = SessionLocal()
    try:
        user = resolve_user_from_token(db, tok)
        out = run_genie_agent(db=db, user=user, message="Find spicy vegetarian food under ₹300.")
        dishes = out.get("recommended_dishes", [])
        assert len(dishes) > 0, "Expected matching vegetarian dishes under ₹300"
        for d in dishes:
            assert d["veg_type"] == "veg", f"Non-veg dish leaked: {d}"
            assert d["price"] < 300, f"Dish price >= ₹300 leaked: {d}"
        assert dishes[0]["spice_level"] >= 4, f"Expected top dish spice >= 4, got {dishes[0]}"
        pending = out.get("pending_confirmation")
        if pending:
            for item in pending["items"]:
                assert item["veg_type"] == "veg"
                assert item["unit_price"] < 300
        assert db.query(Order).filter(Order.user_id == user.id).count() == 0
    finally:
        db.close()


def test_find_jain_food_under_400_regression(client):
    """B: Find Jain food under ₹400 -> verified jain_friendly only, < ₹400, no desserts."""
    tok = get_eval_token(client, diet="jain", allergens=[], city="Bengaluru", budget=1000)
    db = SessionLocal()
    try:
        user = resolve_user_from_token(db, tok)
        out = run_genie_agent(db=db, user=user, message="Find Jain food under ₹400.")
        dishes = out.get("recommended_dishes", [])
        assert len(dishes) > 0
        for d in dishes:
            assert d["veg_type"] == "veg"
            assert d["jain_friendly"] is True
            assert d["price"] < 400
            assert "gulab jamun" not in d["name"].lower() and "rasmalai" not in d["name"].lower()
    finally:
        db.close()


def test_find_nonveg_chicken_under_350_regression(client):
    """C: Find non-vegetarian chicken dishes under ₹350 -> chicken dishes only, < ₹350, no desserts."""
    tok = get_eval_token(client, diet="nonveg", allergens=[], city="Bengaluru", budget=1000)
    db = SessionLocal()
    try:
        user = resolve_user_from_token(db, tok)
        out = run_genie_agent(db=db, user=user, message="Find non-vegetarian chicken dishes under ₹350.")
        dishes = out.get("recommended_dishes", [])
        assert len(dishes) > 0
        for d in dishes:
            assert "chicken" in d["name"].lower(), f"Non-chicken dish returned: {d}"
            assert d["price"] < 350, f"Dish >= ₹350 returned: {d}"
    finally:
        db.close()


def test_find_spicy_chicken_biryani_under_300_regression(client):
    """D: Find spicy chicken biryani under ₹300 -> chicken biryani matching spice & price (Hyderabad)."""
    tok = get_eval_token(client, diet="nonveg", allergens=[], city="Hyderabad", budget=1000)
    db = SessionLocal()
    try:
        user = resolve_user_from_token(db, tok)
        out = run_genie_agent(db=db, user=user, message="Find spicy chicken biryani under ₹300.")
        dishes = out.get("recommended_dishes", [])
        assert len(dishes) > 0
        for d in dishes:
            assert "chicken" in d["name"].lower() and "biryani" in d["name"].lower(), f"Wrong dish: {d}"
            assert d["price"] < 300
            assert d["spice_level"] >= 3
        assert dishes[0]["spice_level"] >= 4
    finally:
        db.close()


def test_find_vegan_no_peanuts_under_250_regression(client):
    """E: Find vegan food without peanuts under ₹250 -> verified vegan, no peanut/dairy/egg, < ₹250."""
    tok = get_eval_token(client, diet="veg", allergens=["peanut"], city="Bengaluru", budget=1000)
    db = SessionLocal()
    try:
        user = resolve_user_from_token(db, tok)
        out = run_genie_agent(db=db, user=user, message="Find vegan food without peanuts under ₹250.")
        dishes = out.get("recommended_dishes", [])
        assert len(dishes) > 0
        for d in dishes:
            assert d["veg_type"] == "veg"
            assert d["allergens"] is not None
            assert not set(d["allergens"]).intersection({"dairy", "egg", "shellfish", "peanut"})
            assert d["price"] < 250
    finally:
        db.close()


def test_cart_sync_multiple_dishes_and_consistent_totals(client):
    """view_cart, add_to_cart, and preview_order must agree on items, subtotal, delivery_fee, tax, and total."""
    tok = get_eval_token(client, diet="veg", allergens=[], city="Bengaluru", budget=2000)
    db = SessionLocal()
    try:
        user = resolve_user_from_token(db, tok)
        uid = user.id
        open_r = db.query(Restaurant).filter(Restaurant.is_open.is_(True), Restaurant.city == "Bengaluru").first()
        veg_dishes = (
            db.query(Dish)
            .filter(Dish.restaurant_id == open_r.id, Dish.veg_type == "veg", Dish.is_available.is_(True))
            .limit(2)
            .all()
        )
        assert len(veg_dishes) == 2

        add1 = call_tool_for_user(uid, "add_to_cart", {"restaurant_id": open_r.id, "dish_id": veg_dishes[0].id, "quantity": 1})
        assert add1["ok"] is True
        add2 = call_tool_for_user(uid, "add_to_cart", {"restaurant_id": open_r.id, "dish_id": veg_dishes[1].id, "quantity": 2})
        assert add2["ok"] is True

        vc = call_tool_for_user(uid, "view_cart", {})
        assert vc["ok"] is True
        prev = call_tool_for_user(uid, "preview_order", {})
        assert prev["ok"] is True

        expected_subtotal = veg_dishes[0].price * 1 + veg_dishes[1].price * 2
        expected_tax = int(round(expected_subtotal * 0.05))
        expected_delivery = 30
        expected_total = expected_subtotal + expected_delivery + expected_tax

        for snap in (add2["cart"], vc["cart"], prev):
            assert snap["subtotal"] == expected_subtotal
            assert snap["delivery_fee"] == expected_delivery
            assert snap["tax"] == expected_tax
            assert snap["total"] == expected_total
            assert len(snap["items"]) == 2

        # preview_order must NOT place the order
        assert db.query(Order).filter(Order.user_id == uid).count() == 0

        # place_order succeeds ONLY after explicit confirmation with preview's confirmation_id
        placed = call_tool_for_user(uid, "place_order", {"confirmation_id": prev["confirmation_id"]})
        assert placed["ok"] is True
        assert placed["status"] == "PLACED"
        assert placed["total"] == expected_total
        assert db.query(Order).filter(Order.user_id == uid).count() == 1
    finally:
        db.close()
