from backend.app.mcp_server import TOOL_REGISTRY, call_tool_for_user
from backend.app.security import resolve_user_from_token
from backend.app.database import SessionLocal
from tests.conftest import get_eval_token


EXPECTED_EIGHT_TOOLS = {
    "search_restaurants",
    "get_menu",
    "add_to_cart",
    "view_cart",
    "preview_order",
    "place_order",
    "track_order",
    "cancel_order",
}


def test_exact_eight_mcp_tools_registered():
    assert set(TOOL_REGISTRY.keys()) == EXPECTED_EIGHT_TOOLS


def test_mcp_endpoint_requires_bearer_token(client):
    r = client.post("/mcp", json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"})
    assert r.status_code == 401

    r_bad = client.post(
        "/mcp",
        headers={"Authorization": "Bearer invalid_token_xyz"},
        json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"},
    )
    assert r_bad.status_code == 401


def test_mcp_tools_full_lifecycle(client):
    tok = get_eval_token(client, diet="veg", allergens=["peanut"], city="Bengaluru", budget=800)
    db = SessionLocal()
    try:
        user = resolve_user_from_token(db, tok)
        assert user is not None
        uid = user.id
    finally:
        db.close()

    # 1. search_restaurants
    sr = call_tool_for_user(uid, "search_restaurants", {"city": "Bengaluru", "max_delivery_eta": 45})
    assert sr["ok"] is True
    assert sr["count"] > 0
    open_rest = next(r for r in sr["restaurants"] if r["is_open"])

    # 2. get_menu
    menu = call_tool_for_user(uid, "get_menu", {"restaurant_id": open_rest["id"]})
    assert menu["ok"] is True
    assert menu["returned_dishes"] > 0
    dish = menu["dishes"][0]
    assert dish["veg_type"] == "veg"
    assert "peanut" not in (dish["allergens"] or [])

    # 3. add_to_cart
    added = call_tool_for_user(uid, "add_to_cart", {"restaurant_id": open_rest["id"], "dish_id": dish["id"], "quantity": 1})
    assert added["ok"] is True

    # 4. view_cart
    vc = call_tool_for_user(uid, "view_cart", {})
    assert vc["ok"] is True
    assert vc["cart"]["item_count"] == 1

    # 5. preview_order
    prev = call_tool_for_user(uid, "preview_order", {})
    assert prev["ok"] is True
    cid = prev["confirmation_id"]
    assert cid.startswith("cfm_")

    # 6. place_order
    placed = call_tool_for_user(uid, "place_order", {"confirmation_id": cid})
    assert placed["ok"] is True
    oid = placed["order_id"]
    assert placed["status"] == "PLACED"

    # 7. track_order
    tracked = call_tool_for_user(uid, "track_order", {"order_id": oid})
    assert tracked["ok"] is True
    assert tracked["status"] == "PLACED"

    # 8. cancel_order
    cancelled = call_tool_for_user(uid, "cancel_order", {"order_id": oid})
    assert cancelled["ok"] is True
    assert cancelled["status"] == "CANCELLED"
