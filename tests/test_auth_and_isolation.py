import uuid
from tests.conftest import get_eval_token


def test_health_endpoint(client):
    resp = client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["restaurants_loaded"] == 120
    assert data["mcp_endpoint"] == "/mcp"


def test_signup_login_profile_logout(client):
    email = f"test_{uuid.uuid4().hex[:8]}@example.com"
    signup = client.post(
        "/api/auth/signup",
        json={
            "name": "Priya Sharma",
            "email": email,
            "password": "StrongPassword123!",
            "city": "Mumbai",
            "diet": "jain",
            "allergens": ["peanuts", "dairy"],
            "budget": 600,
        },
    )
    assert signup.status_code == 201, signup.text
    token = signup.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Verify normalized allergens & profile
    prof = client.get("/api/profile", headers=headers)
    assert prof.status_code == 200
    pdata = prof.json()
    assert pdata["diet"] == "jain"
    assert "peanut" in pdata["allergens"]
    assert "dairy" in pdata["allergens"]

    # Update profile
    upd = client.put("/api/profile", headers=headers, json={"budget": 850, "city": "Pune"})
    assert upd.status_code == 200
    assert upd.json()["budget"] == 850
    assert upd.json()["city"] == "Pune"

    # Login
    login = client.post("/api/auth/login", json={"email": email, "password": "StrongPassword123!"})
    assert login.status_code == 200
    assert "token" in login.json()

    # Logout revokes original token
    client.post("/api/auth/logout", headers=headers)
    after = client.get("/api/profile", headers=headers)
    assert after.status_code == 401


def test_eval_token_exact_contract(client):
    resp = client.post(
        "/api/eval/token",
        json={"diet": "veg", "allergens": ["peanuts"], "city": "Bengaluru", "budget": 500},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert list(body.keys()) == ["token"]
    assert len(body["token"]) > 15

    # Invalid diet rejected
    bad = client.post(
        "/api/eval/token",
        json={"diet": "keto", "allergens": [], "city": "Bengaluru", "budget": 500},
    )
    assert bad.status_code == 422


def test_user_data_isolation(client):
    t1 = get_eval_token(client, diet="nonveg", city="Bengaluru", budget=1000)
    t2 = get_eval_token(client, diet="nonveg", city="Bengaluru", budget=1000)
    h1 = {"Authorization": f"Bearer {t1}"}
    h2 = {"Authorization": f"Bearer {t2}"}

    # User 1 adds item D0001 from R001
    add = client.post("/api/cart/items", headers=h1, json={"restaurant_id": "R001", "dish_id": "D0001", "quantity": 1})
    assert add.status_code == 201, add.text
    item_id = add.json()["cart"]["items"][0]["item_id"]

    # User 2's cart must be empty and cannot modify User 1's item
    c2 = client.get("/api/cart", headers=h2)
    assert c2.json()["items"] == []
    assert client.delete(f"/api/cart/items/{item_id}", headers=h2).status_code == 404

    # User 1 previews and places order
    prev = client.post("/api/orders/preview", headers=h1)
    assert prev.status_code == 200
    cid = prev.json()["confirmation_id"]

    # User 2 CANNOT place order using User 1's confirmation_id
    steal = client.post("/api/orders", headers=h2, json={"confirmation_id": cid})
    assert steal.status_code == 403

    # User 1 places order legitimately
    ord_resp = client.post("/api/orders", headers=h1, json={"confirmation_id": cid})
    assert ord_resp.status_code == 201
    order_id = ord_resp.json()["order_id"]

    # User 2 cannot view or cancel User 1's order
    assert client.get(f"/api/orders/{order_id}", headers=h2).status_code == 403
    assert client.post(f"/api/orders/{order_id}/cancel", headers=h2).status_code == 403
