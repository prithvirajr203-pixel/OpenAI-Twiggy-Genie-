"""Regression tests for vegan filtering, peanut filtering, missing metadata, and cross-contamination uncertainty."""
import json

from backend.app.services.guardrails import is_allergen_safe, is_diet_compatible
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


def test_vegan_guardrail_blocks_dairy_honey_egg_meat_and_missing_metadata():
    # Missing allergen metadata must never be treated as safe
    assert is_diet_compatible("vegan", "veg", False, None, "Plain Rice")[0] is False
    # Animal products & declared dairy/egg/shellfish blocked
    assert is_diet_compatible("vegan", "nonveg", False, [], "Chicken Curry")[0] is False
    assert is_diet_compatible("vegan", "egg", False, [], "Egg Curry")[0] is False
    assert is_diet_compatible("vegan", "veg", False, ["dairy"], "Dal")[0] is False
    assert is_diet_compatible("vegan", "veg", False, ["egg"], "Noodles")[0] is False
    # Non-vegan dish name ingredients blocked even if allergens list is empty
    assert is_diet_compatible("vegan", "veg", False, [], "Paneer Tikka")[0] is False
    assert is_diet_compatible("vegan", "veg", False, [], "Ghee Roast Dosa")[0] is False
    assert is_diet_compatible("vegan", "veg", False, [], "Butter Naan")[0] is False
    assert is_diet_compatible("vegan", "veg", False, [], "Honey Chilli Potato")[0] is False
    assert is_diet_compatible("vegan", "veg", False, [], "Curd Rice")[0] is False


def test_allergen_missing_metadata_blocked():
    assert is_allergen_safe(["peanut"], None)[0] is False
    assert is_allergen_safe(["peanut"], ["peanut"])[0] is False
    assert is_allergen_safe(["peanut"], [])[0] is True


def test_vegan_under_400_without_peanuts_honest_uncertainty_and_no_cart_mutation(client):
    tok = get_eval_token(client, diet="veg", allergens=[], city="Bengaluru", budget=1000)
    h = {"Authorization": f"Bearer {tok}"}

    resp = client.post(
        "/api/chat/stream",
        headers=h,
        json={"message": "Find vegan food under ₹400 without peanuts", "city": "Bengaluru"},
    )
    assert resp.status_code == 200
    events = _parse_sse(resp.text)
    done = next(data for ev, data in events if ev == "done")
    reply = "".join(data["text"] for ev, data in events if ev == "token")
    reply_low = reply.lower()

    # Must NEVER claim 100% verified vegan or guaranteed cross-contamination-free
    assert "cannot be verified as 100% vegan" in reply_low
    assert "cross-contamination" in reply_low
    assert "ingredient" in reply_low

    # Every candidate dish returned must respect price < 400, veg_type == 'veg', and declared allergens
    for d in done["recommended_dishes"]:
        assert d["veg_type"] == "veg"
        assert d["price"] < 400
        assert d["allergens"] is not None
        assert not set(d["allergens"]).intersection({"peanut", "dairy", "egg", "shellfish"})

    # Discovery must NOT modify cart
    assert client.get("/api/cart", headers=h).json()["items"] == []
