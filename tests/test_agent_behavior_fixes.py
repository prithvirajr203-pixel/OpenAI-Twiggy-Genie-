"""Tests for exact restaurant ID lookup, strict veg/nonveg/price filtering,
rating sorting, restaurant-dish relationships, MCP tool selection, and plain-text formatting.
"""
from backend.app.database import SessionLocal
from backend.app.models import Restaurant
from backend.app.security import resolve_user_from_token
from backend.app.services.agent import run_genie_agent
from tests.conftest import get_eval_token


def test_1_exact_restaurant_id_lookup(client):
    tok = get_eval_token(client, diet="nonveg", allergens=[], city="Bengaluru", budget=1000)
    db = SessionLocal()
    try:
        user = resolve_user_from_token(db, tok)
        rest = db.query(Restaurant).first()
        assert rest is not None
        out = run_genie_agent(db=db, user=user, message=f"Tell me about {rest.id}")
        assert len(out["recommended_restaurants"]) == 1
        assert out["recommended_restaurants"][0]["id"] == rest.id
        assert rest.name in out["reply"]
        tool_names = [t["tool"] for t in out["tool_events"]]
        assert "get_menu" in tool_names
        assert "search_restaurants" not in tool_names
    finally:
        db.close()


def test_2_invalid_restaurant_id(client):
    tok = get_eval_token(client, diet="nonveg", allergens=[], city="Bengaluru", budget=1000)
    db = SessionLocal()
    try:
        user = resolve_user_from_token(db, tok)
        out = run_genie_agent(db=db, user=user, message="Show restaurant R999")
        assert out["recommended_restaurants"] == []
        assert "not found" in out["reply"].lower()
        assert "R999" in out["reply"]
        tool_names = [t["tool"] for t in out["tool_events"]]
        assert "search_restaurants" not in tool_names
    finally:
        db.close()


def test_3_strict_vegetarian_filtering(client):
    tok = get_eval_token(client, diet="nonveg", allergens=[], city="Bengaluru", budget=1000)
    db = SessionLocal()
    try:
        user = resolve_user_from_token(db, tok)
        out = run_genie_agent(db=db, user=user, message="Find vegetarian food under ₹300.")
        dishes = out["recommended_dishes"]
        assert len(dishes) > 0
        for d in dishes:
            assert d["veg_type"] == "veg"
    finally:
        db.close()


def test_4_strict_nonvegetarian_filtering(client):
    tok = get_eval_token(client, diet="nonveg", allergens=[], city="Bengaluru", budget=1000)
    db = SessionLocal()
    try:
        user = resolve_user_from_token(db, tok)
        out = run_genie_agent(db=db, user=user, message="Find non-vegetarian food under ₹200.")
        dishes = out["recommended_dishes"]
        assert len(dishes) > 0
        for d in dishes:
            assert d["veg_type"] == "nonveg", f"Veg/egg dish leaked into non-veg search: {d}"
    finally:
        db.close()


def test_5_price_filtering_under_200(client):
    tok = get_eval_token(client, diet="nonveg", allergens=[], city="Bengaluru", budget=1000)
    db = SessionLocal()
    try:
        user = resolve_user_from_token(db, tok)
        out = run_genie_agent(db=db, user=user, message="Find non-vegetarian food under ₹200.")
        dishes = out["recommended_dishes"]
        assert len(dishes) > 0
        for d in dishes:
            assert d["price"] <= 200, f"Dish above ₹200 returned: {d}"
    finally:
        db.close()


def test_6_restaurant_rating_sorting(client):
    tok = get_eval_token(client, diet="veg", allergens=[], city="Bengaluru", budget=500)
    db = SessionLocal()
    try:
        user = resolve_user_from_token(db, tok)
        out = run_genie_agent(db=db, user=user, message="Show me the highest-rated open restaurants.")
        rests = out["recommended_restaurants"]
        assert len(rests) > 1
        ratings = [float(r["rating"]) for r in rests]
        assert ratings == sorted(ratings, reverse=True)
        for r in rests:
            assert r["is_open"] is True
    finally:
        db.close()


def test_7_restaurant_and_dish_relationship_validation(client):
    tok = get_eval_token(client, diet="nonveg", allergens=[], city="Bengaluru", budget=1000)
    db = SessionLocal()
    try:
        user = resolve_user_from_token(db, tok)
        rest = db.query(Restaurant).filter(Restaurant.is_open == True).first()  # noqa: E712
        assert rest is not None
        out = run_genie_agent(db=db, user=user, message=f"Show dishes from {rest.id}")
        dishes = out["recommended_dishes"]
        assert len(dishes) > 0
        for d in dishes:
            assert d["restaurant_id"] == rest.id
    finally:
        db.close()


def test_8_mcp_tool_selection(client):
    tok = get_eval_token(client, diet="nonveg", allergens=[], city="Bengaluru", budget=1000)
    db = SessionLocal()
    try:
        user = resolve_user_from_token(db, tok)
        rest = db.query(Restaurant).first()
        # Exact ID lookup -> get_menu only (no search_restaurants)
        r_exact = run_genie_agent(db=db, user=user, message=f"Show {rest.id}")
        exact_tools = [t["tool"] for t in r_exact["tool_events"]]
        assert "get_menu" in exact_tools
        assert "search_restaurants" not in exact_tools

        # Restaurant recommendation -> search_restaurants only (no get_menu)
        r_rests = run_genie_agent(db=db, user=user, message="Show me the highest-rated open restaurants.")
        rest_tools = [t["tool"] for t in r_rests["tool_events"]]
        assert "search_restaurants" in rest_tools
        assert "get_menu" not in rest_tools

        # Dish discovery -> search_restaurants + get_menu
        r_dishes = run_genie_agent(db=db, user=user, message="Find vegetarian food under ₹300.")
        dish_tools = [t["tool"] for t in r_dishes["tool_events"]]
        assert "search_restaurants" in dish_tools
        assert "get_menu" in dish_tools
    finally:
        db.close()


def test_9_customer_facing_response_formatting(client):
    tok = get_eval_token(client, diet="nonveg", allergens=[], city="Bengaluru", budget=1000)
    db = SessionLocal()
    try:
        user = resolve_user_from_token(db, tok)
        out = run_genie_agent(db=db, user=user, message="Find non-vegetarian food under ₹200.")
        reply = out["reply"]
        for forbidden in ["**", "##", "`", "⚠️", "★"]:
            assert forbidden not in reply, f"Forbidden formatting {forbidden!r} found in reply: {reply}"
        assert "1. " in reply
        assert "Price: ₹" in reply
        assert "Restaurant: " in reply
        assert "Rating: " in reply
        assert "Spice Level: " in reply
    finally:
        db.close()


def test_10_suppression_of_internal_mcp_activity_logs(client):
    tok = get_eval_token(client, diet="nonveg", allergens=[], city="Bengaluru", budget=1000)
    db = SessionLocal()
    try:
        user = resolve_user_from_token(db, tok)
        for prompt in [
            "Show me the highest-rated open restaurants.",
            "Find vegetarian food under ₹300.",
            "Tell me about R001",
        ]:
            reply = run_genie_agent(db=db, user=user, message=prompt)["reply"]
            for leaked in ["MCP Activity", "Tool Calls", "search_restaurants", "get_menu", "add_to_cart", "preview_order", "place_order"]:
                assert leaked not in reply, f"Internal log/tool name {leaked!r} leaked in reply: {reply}"
    finally:
        db.close()


def test_11_dish_recommendation_diversity(client):
    tok = get_eval_token(client, diet="nonveg", allergens=[], city="Bengaluru", budget=1000)
    db = SessionLocal()
    try:
        user = resolve_user_from_token(db, tok)
        out = run_genie_agent(db=db, user=user, message="Find vegetarian food under ₹300.")
        dishes = out["recommended_dishes"]
        assert len(dishes) == 5
        names = [d["name"].strip().lower() for d in dishes]
        assert len(set(names)) == len(names), f"Duplicate dish names returned: {names}"
    finally:
        db.close()


def test_12_dish_card_synchronization_all_five(client):
    tok = get_eval_token(client, diet="nonveg", allergens=[], city="Bengaluru", budget=1000)
    db = SessionLocal()
    try:
        user = resolve_user_from_token(db, tok)
        out = run_genie_agent(db=db, user=user, message="Find non-vegetarian food under ₹200.")
        dishes = out["recommended_dishes"]
        reply = out["reply"]
        assert len(dishes) == 5
        for idx, d in enumerate(dishes, start=1):
            assert f"{idx}. {d['name']}" in reply
            assert f"Price: ₹{d['price']}" in reply
            assert f"Spice Level: {d['spice_level']}/5" in reply
            assert d.get("restaurant_name")
            assert d.get("restaurant_id")
    finally:
        db.close()


def test_13_restaurant_metadata_matches_database(client):
    tok = get_eval_token(client, diet="veg", allergens=[], city="Bengaluru", budget=500)
    db = SessionLocal()
    try:
        user = resolve_user_from_token(db, tok)
        out = run_genie_agent(db=db, user=user, message="Show me the highest-rated open restaurants.")
        for r in out["recommended_restaurants"]:
            db_r = db.query(Restaurant).filter(Restaurant.id == r["id"]).first()
            assert db_r is not None
            assert r["name"] == db_r.name
            assert r["cuisine"] == db_r.cuisine
            assert float(r["rating"]) == float(db_r.rating)
            assert r["city"] == db_r.city
    finally:
        db.close()


def test_14_unavailable_dish_explains_without_inventing_or_adding(client):
    from backend.app.models import CartItem

    tok = get_eval_token(client, diet="nonveg", allergens=[], city="Bengaluru", budget=1000)
    db = SessionLocal()
    try:
        user = resolve_user_from_token(db, tok)
        out = run_genie_agent(db=db, user=user, message="Find spicy lobster under ₹200.")
        assert out["recommended_dishes"] == []
        assert "no verified" in out["reply"].lower() or "not found" in out["reply"].lower()
        assert db.query(CartItem).filter(CartItem.user_id == user.id).count() == 0
    finally:
        db.close()


def test_15_cart_adds_available_dish_without_auto_order(client):
    from backend.app.mcp_server import call_tool_for_user
    from backend.app.models import Dish, Order

    tok = get_eval_token(client, diet="nonveg", allergens=[], city="Bengaluru", budget=1000)
    db = SessionLocal()
    try:
        user = resolve_user_from_token(db, tok)
        open_rest = db.query(Restaurant).filter(Restaurant.is_open == True).first()  # noqa: E712
        assert open_rest is not None
        dish = db.query(Dish).filter(Dish.restaurant_id == open_rest.id).first()
        assert dish is not None
        res = call_tool_for_user(
            user.id,
            "add_to_cart",
            {"restaurant_id": open_rest.id, "dish_id": dish.id, "quantity": 2},
        )
        assert res["ok"] is True
        items = res["cart"]["items"]
        assert len(items) == 1
        assert items[0]["dish_id"] == dish.id
        assert items[0]["quantity"] == 2
        assert db.query(Order).filter(Order.user_id == user.id).count() == 0
    finally:
        db.close()
