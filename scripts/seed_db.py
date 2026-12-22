"""Seed the Twiggy Genie database from the official dataset (120 restaurants, 3,000 dishes).

Preserves exact restaurant IDs (R001-R120) and dish IDs (D0001-D3000) and all original fields.
Safe to run multiple times (idempotent upsert).
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.app.config import get_settings
from backend.app.database import Base, SessionLocal, engine
from backend.app.models import Dish, Restaurant, User
from backend.app.security import generate_user_id, hash_password
from backend.app.services.eta import get_city_center
from backend.app.services.guardrails import normalize_allergens


def seed(dataset_dir: Path | None = None, create_demo_user: bool = True) -> dict:
    settings = get_settings()
    data_path = dataset_dir or (ROOT / settings.dataset_dir)
    if not data_path.exists():
        raise FileNotFoundError(f"Dataset directory not found: {data_path}")

    Base.metadata.create_all(bind=engine)
    rests_raw = json.loads((data_path / "restaurants.json").read_text(encoding="utf-8"))
    dishes_raw = json.loads((data_path / "dishes.json").read_text(encoding="utf-8"))

    db = SessionLocal()
    r_count = 0
    d_count = 0
    try:
        for r in rests_raw:
            rid = str(r.get("id", "")).strip()
            if not rid:
                continue
            lat = float(r["lat"]) if r.get("lat") is not None else get_city_center(r.get("city"))[0]
            lng = float(r["lng"]) if r.get("lng") is not None else get_city_center(r.get("city"))[1]
            obj = Restaurant(
                id=rid,
                name=str(r.get("name") or f"Restaurant {rid}"),
                city=str(r.get("city") or "Bengaluru"),
                cuisine=str(r.get("cuisine") or "Indian"),
                description=str(r.get("description") or ""),
                lat=lat,
                lng=lng,
                rating=float(r["rating"]) if r.get("rating") is not None else 4.0,
                open_hours=str(r.get("open_hours") or "10:00-23:00"),
                is_open=bool(r.get("is_open", True)),
                price_band=int(r["price_band"]) if r.get("price_band") is not None else 2,
            )
            db.merge(obj)
            r_count += 1
        db.commit()

        for d in dishes_raw:
            did = str(d.get("id", "")).strip()
            rid = str(d.get("restaurant_id", "")).strip()
            if not did or not rid:
                continue
            raw_allergens = d.get("allergens")
            allergens = None if raw_allergens is None else normalize_allergens(raw_allergens)
            veg_type = str(d["veg_type"]).strip().lower() if d.get("veg_type") is not None else None
            jain_val = bool(d["jain_friendly"]) if d.get("jain_friendly") is not None else None
            obj = Dish(
                id=did,
                restaurant_id=rid,
                name=str(d.get("name") or f"Dish {did}"),
                veg_type=veg_type,
                jain_friendly=jain_val,
                spice_level=int(d["spice_level"]) if d.get("spice_level") is not None else 1,
                allergens=allergens,
                price=int(round(float(d["price"]))) if d.get("price") is not None else 199,
                prep_minutes=int(d["prep_minutes"]) if d.get("prep_minutes") is not None else 20,
                rating=float(d["rating"]) if d.get("rating") is not None else 4.0,
                is_available=bool(d.get("is_available", True)),
            )
            db.merge(obj)
            d_count += 1
        db.commit()

        if create_demo_user:
            demo_email = "demo@twiggy.ai"
            if not db.query(User).filter(User.email == demo_email).first():
                lat, lng = get_city_center("Bengaluru")
                db.add(
                    User(
                        id=generate_user_id(),
                        name="Aarav Mehta",
                        email=demo_email,
                        password_hash=hash_password("TwiggyDemo123!"),
                        delivery_address="Indiranagar 100 Feet Road, Bengaluru",
                        delivery_lat=lat,
                        delivery_lng=lng,
                        city="Bengaluru",
                        diet="veg",
                        allergens=["peanut"],
                        budget=500,
                        is_eval=False,
                    )
                )
                db.commit()

        return {"restaurants": r_count, "dishes": d_count}
    finally:
        db.close()


if __name__ == "__main__":
    summary = seed()
    print(f"Seeded successfully: {summary['restaurants']} restaurants, {summary['dishes']} dishes.")
