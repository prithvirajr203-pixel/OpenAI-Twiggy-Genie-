"""Tests for location-aware restaurant discovery, GPS geocoding, and strict diet vs near-me handling."""
import json

from backend.app.database import SessionLocal
from backend.app.models import User
from backend.app.security import resolve_user_from_token
from backend.app.services.eta import resolve_city_from_coords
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


def _chat(client, token: str, message: str, city: str | None = None):
    body = {"message": message}
    if city is not None:
        body["city"] = city
    resp = client.post("/api/chat/stream", headers={"Authorization": f"Bearer {token}"}, json=body)
    assert resp.status_code == 200, resp.text
    events = _parse_sse(resp.text)
    done = next(data for ev, data in events if ev == "done")
    reply = "".join(data["text"] for ev, data in events if ev == "token")
    return reply, done


def test_coordinate_geocoding_and_out_of_area_rejection(client):
    city_hyd, dist_hyd = resolve_city_from_coords(17.3900, 78.4800)
    assert city_hyd == "Hyderabad"
    assert dist_hyd < 10

    city_far, _ = resolve_city_from_coords(51.5074, -0.1278)  # London
    assert city_far is None

    tok = get_eval_token(client, diet="nonveg", allergens=[], city="Bengaluru", budget=1000)
    h = {"Authorization": f"Bearer {tok}"}

    # Valid GPS coordinates near Mumbai update profile city to Mumbai
    upd = client.put("/api/profile", headers=h, json={"delivery_lat": 19.0760, "delivery_lng": 72.8777})
    assert upd.status_code == 200
    assert upd.json()["city"] == "Mumbai"

    # Out-of-service-area coordinates rejected cleanly
    bad = client.put("/api/profile", headers=h, json={"delivery_lat": 51.5074, "delivery_lng": -0.1278})
    assert bad.status_code == 400


def test_near_me_across_different_selected_locations_and_cart_untouched(client):
    tok = get_eval_token(client, diet="nonveg", allergens=[], city="Hyderabad", budget=1000)
    h = {"Authorization": f"Bearer {tok}"}

    # Seed existing cart item at R001 to verify near-me searches never touch cart
    assert client.post("/api/cart/items", headers=h, json={"restaurant_id": "R001", "dish_id": "D0005", "quantity": 1}).status_code == 201

    # 1. Hyderabad has Chicken Biryani -> finds it and leaves cart untouched
    reply_hyd, done_hyd = _chat(client, tok, "Find chicken biryani near me.", city="Hyderabad")
    assert len(done_hyd["recommended_dishes"]) > 0
    assert any("biryani" in d["name"].lower() and "chicken" in d["name"].lower() for d in done_hyd["recommended_dishes"])

    # 2. Switching location to Mumbai finds Mumbai chicken biryani
    reply_mum, done_mum = _chat(client, tok, "Find chicken biryani near me.", city="Mumbai")
    assert len(done_mum["recommended_dishes"]) > 0
    assert "Mumbai" in reply_mum

    # Cart remained completely untouched
    cart = client.get("/api/cart", headers=h).json()
    assert len(cart["items"]) == 1
    assert cart["items"][0]["dish_id"] == "D0005"


def test_saved_veg_profile_vs_chicken_biryani_near_me(client):
    tok = get_eval_token(client, diet="veg", allergens=[], city="Hyderabad", budget=1000)
    h = {"Authorization": f"Bearer {tok}"}

    reply, done = _chat(client, tok, "Find chicken biryani near me.")
    assert "veg" in reply.lower()
    assert "conflict" in reply.lower() or "clarify" in reply.lower() or "alternatives" in reply.lower() or "update your profile" in reply.lower()
    assert done["recommended_dishes"] == []
    assert client.get("/api/cart", headers=h).json()["items"] == []


def test_missing_location_asks_user_instead_of_hardcoding_bengaluru(client):
    tok = get_eval_token(client, diet="nonveg", allergens=[], city="Bengaluru", budget=1000)
    db = SessionLocal()
    try:
        u = resolve_user_from_token(db, tok)
        u.city = ""
        u.delivery_lat = None
        u.delivery_lng = None
        db.commit()
    finally:
        db.close()

    reply, done = _chat(client, tok, "Find chicken biryani near me.")
    assert "select a city" in reply.lower() or "location" in reply.lower()
    assert done["recommended_dishes"] == []


def test_greeting_and_profile_inquiry_do_not_trigger_discovery_or_cart(client):
    tok = get_eval_token(client, diet="jain", allergens=["peanut"], city="Pune", budget=650)
    h = {"Authorization": f"Bearer {tok}"}

    greet, done_g = _chat(client, tok, "Vanakkam!")
    assert "welcome to twiggy genie" in greet.lower()
    assert done_g["tool_events"] == []

    prof_reply, done_p = _chat(client, tok, "What dietary preference and allergens are saved in my profile?")
    assert "jain" in prof_reply.lower()
    assert "peanut" in prof_reply.lower()
    assert "pune" in prof_reply.lower()
    assert done_p["recommended_dishes"] == []
    assert done_p["recommended_restaurants"] == []
    assert client.get("/api/cart", headers=h).json()["items"] == []
