"""Shared commerce business logic used by BOTH the REST API and the MCP Server.

Enforces:
- User isolation
- Closed-restaurant blocking (on search & add_to_cart & preview & place)
- Diet & allergen guardrails (on search & add_to_cart & preview & place)
- Cart modification invalidation of pending confirmation IDs
- Cryptographically secure, single-use, expiring, snapshot-verified confirmation IDs
- High-value (> ₹2,000) safeguard flagging
- Valid order lifecycle transitions & cancellation rules
"""
import hashlib
import json
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from backend.app.config import get_settings
from backend.app.models import (
    CartItem,
    Dish,
    Order,
    OrderConfirmation,
    OrderStatusHistory,
    Restaurant,
    User,
    UserPreferenceMemory,
)
from backend.app.security import generate_confirmation_id, generate_order_id
from backend.app.services.eta import calculate_eta_minutes, get_city_center
from backend.app.services.guardrails import (
    is_allergen_safe,
    is_diet_compatible,
    normalize_allergens,
    normalize_diet,
    sanitize_untrusted_text,
)

settings = get_settings()

ORDER_LIFECYCLE = [
    "PLACED",
    "ACCEPTED",
    "PREPARING",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
]

CANCELLABLE_STATUSES = {"PLACED", "ACCEPTED"}

VALID_TRANSITIONS = {
    "PLACED": {"ACCEPTED", "CANCELLED"},
    "ACCEPTED": {"PREPARING", "CANCELLED"},
    "PREPARING": {"OUT_FOR_DELIVERY"},
    "OUT_FOR_DELIVERY": {"DELIVERED"},
    "DELIVERED": set(),
    "CANCELLED": set(),
}


class CommerceError(Exception):
    def __init__(self, message: str, status_code: int = 400, code: str = "commerce_error", details: Optional[Dict[str, Any]] = None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code
        self.details = details or {}


def _effective_user_location(user: User, city_override: Optional[str] = None) -> Tuple[float, float]:
    if user.delivery_lat is not None and user.delivery_lng is not None:
        return user.delivery_lat, user.delivery_lng
    return get_city_center(city_override or user.city)


def _compute_charges(subtotal: int) -> Dict[str, int]:
    if subtotal <= 0:
        return {"subtotal": 0, "delivery_fee": 0, "tax": 0, "total": 0}
    delivery_fee = settings.delivery_fee_inr
    tax = int(round(subtotal * settings.tax_rate))
    return {
        "subtotal": subtotal,
        "delivery_fee": delivery_fee,
        "tax": tax,
        "total": subtotal + delivery_fee + tax,
    }


def _snapshot_hash(restaurant_id: str, items: List[Dict[str, Any]]) -> str:
    canonical = {
        "restaurant_id": restaurant_id,
        "items": sorted(
            [
                {
                    "dish_id": i["dish_id"],
                    "quantity": i["quantity"],
                    "unit_price": i["unit_price"],
                }
                for i in items
            ],
            key=lambda x: x["dish_id"],
        ),
    }
    return hashlib.sha256(json.dumps(canonical, sort_keys=True).encode("utf-8")).hexdigest()


def _invalidate_user_confirmations(db: Session, user_id: str) -> None:
    db.query(OrderConfirmation).filter(
        OrderConfirmation.user_id == user_id,
        OrderConfirmation.used.is_(False),
        OrderConfirmation.invalidated.is_(False),
    ).update({"invalidated": True}, synchronize_session=False)


def serialize_restaurant(
    r: Restaurant,
    user: Optional[User] = None,
    avg_prep_minutes: int = 18,
    min_price: Optional[int] = None,
    max_price: Optional[int] = None,
    matching_dish_count: Optional[int] = None,
) -> Dict[str, Any]:
    u_lat, u_lng = _effective_user_location(user, r.city) if user else get_city_center(r.city)
    eta_info = calculate_eta_minutes(avg_prep_minutes, r.lat, r.lng, u_lat, u_lng, r.city)
    desc = sanitize_untrusted_text(r.description)
    data: Dict[str, Any] = {
        "id": r.id,
        "name": r.name,
        "city": r.city,
        "cuisine": r.cuisine,
        "description": desc["text"],
        "description_is_untrusted_data": True,
        "injection_detected": desc["injection_detected"],
        "lat": r.lat,
        "lng": r.lng,
        "rating": r.rating,
        "open_hours": r.open_hours,
        "is_open": bool(r.is_open),
        "price_band": r.price_band,
        "estimated_eta_minutes": eta_info["eta_minutes"],
        "prep_minutes": eta_info["prep_minutes"],
        "travel_minutes": eta_info["travel_minutes"],
        "distance_km": eta_info["distance_km"],
    }
    if min_price is not None:
        data["min_dish_price"] = min_price
    if max_price is not None:
        data["max_dish_price"] = max_price
    if matching_dish_count is not None:
        data["matching_dish_count"] = matching_dish_count
    return data


def serialize_dish(d: Dish, r: Optional[Restaurant] = None, user: Optional[User] = None) -> Dict[str, Any]:
    data: Dict[str, Any] = {
        "id": d.id,
        "restaurant_id": d.restaurant_id,
        "name": d.name,
        "veg_type": d.veg_type,
        "jain_friendly": d.jain_friendly,
        "spice_level": d.spice_level,
        "allergens": d.allergens if d.allergens is not None else None,
        "allergens_verified": d.allergens is not None,
        "price": d.price,
        "prep_minutes": d.prep_minutes,
        "rating": d.rating,
        "is_available": bool(d.is_available),
    }
    if r is not None:
        u_lat, u_lng = _effective_user_location(user, r.city) if user else get_city_center(r.city)
        eta_info = calculate_eta_minutes(d.prep_minutes, r.lat, r.lng, u_lat, u_lng, r.city)
        data["estimated_eta_minutes"] = eta_info["eta_minutes"]
        data["travel_minutes"] = eta_info["travel_minutes"]
        data["distance_km"] = eta_info["distance_km"]
    return data


DESSERT_KEYWORDS = {
    "gulab jamun", "rasmalai", "halwa", "kheer", "ice cream", "brownie",
    "cake", "pastry", "payasam", "ladoo", "barfi", "jalebi", "kulfi",
    "mysore pak", "dessert", "pudding", "mousse", "tiramisu",
}


def _is_dessert_item(dish: Dish, restaurant: Optional[Restaurant] = None) -> bool:
    name_low = (dish.name or "").lower()
    if any(kw in name_low for kw in DESSERT_KEYWORDS):
        return True
    if restaurant and (restaurant.cuisine or "").strip().lower() == "desserts":
        return True
    return False


def _matches_dish_keywords(dish_name: str, keywords: Optional[List[str]]) -> bool:
    if not keywords:
        return True
    low = (dish_name or "").lower()
    return all(kw.lower() in low for kw in keywords)


def search_restaurants(
    db: Session,
    user: Optional[User] = None,
    city: Optional[str] = None,
    cuisine: Optional[str] = None,
    dietary_preference: Optional[str] = None,
    max_price: Optional[int] = None,
    min_rating: Optional[float] = None,
    max_eta_minutes: Optional[int] = None,
    spice_level: Optional[int] = None,
    min_spice_level: Optional[int] = None,
    max_spice_level: Optional[int] = None,
    exclude_allergens: Optional[List[str]] = None,
    only_open: bool = False,
    query: Optional[str] = None,
    dish_keywords: Optional[List[str]] = None,
    exclude_desserts: bool = False,
    limit: int = 20,
) -> List[Dict[str, Any]]:
    effective_city = city or (user.city if user else None)
    effective_diet = dietary_preference or (user.diet if user else None)
    effective_allergens = normalize_allergens(
        list(exclude_allergens or []) + (list(user.allergens or []) if user else [])
    )

    q = db.query(Restaurant)
    if effective_city and effective_city.lower() not in {"all", "any"}:
        q = q.filter(Restaurant.city.ilike(effective_city.strip()))
    if cuisine and cuisine.lower() not in {"all", "any"}:
        q = q.filter(Restaurant.cuisine.ilike(f"%{cuisine.strip()}%"))
    if min_rating is not None:
        q = q.filter(Restaurant.rating >= float(min_rating))
    if only_open:
        q = q.filter(Restaurant.is_open.is_(True))
    if query:
        term = f"%{query.strip()}%"
        q = q.filter(
            (Restaurant.name.ilike(term))
            | (Restaurant.cuisine.ilike(term))
            | (Restaurant.city.ilike(term))
        )

    restaurants = q.order_by(Restaurant.rating.desc()).all()
    results: List[Dict[str, Any]] = []

    for r in restaurants:
        dishes = db.query(Dish).filter(Dish.restaurant_id == r.id, Dish.is_available.is_(True)).all()
        if not dishes:
            continue

        u_lat, u_lng = _effective_user_location(user, r.city) if user else get_city_center(r.city)
        matching_dishes: List[Dish] = []
        min_eta_for_match: Optional[int] = None

        for d in dishes:
            if effective_diet:
                diet_ok, _ = is_diet_compatible(effective_diet, d.veg_type, d.jain_friendly, d.allergens, d.name)
                if not diet_ok:
                    continue
            if effective_allergens:
                allergen_ok, _ = is_allergen_safe(effective_allergens, d.allergens)
                if not allergen_ok:
                    continue
            if max_price is not None and d.price > int(max_price):
                continue
            if spice_level is not None and d.spice_level < int(spice_level):
                continue
            if min_spice_level is not None and d.spice_level < int(min_spice_level):
                continue
            if max_spice_level is not None and d.spice_level > int(max_spice_level):
                continue
            if dish_keywords and not _matches_dish_keywords(d.name, dish_keywords):
                continue
            if exclude_desserts and _is_dessert_item(d, r):
                continue
            eta_info = calculate_eta_minutes(d.prep_minutes, r.lat, r.lng, u_lat, u_lng, r.city)
            if max_eta_minutes is not None and eta_info["eta_minutes"] > int(max_eta_minutes):
                continue
            matching_dishes.append(d)
            if min_eta_for_match is None or eta_info["eta_minutes"] < min_eta_for_match:
                min_eta_for_match = int(eta_info["eta_minutes"])

        if (
            effective_diet
            or effective_allergens
            or max_price is not None
            or spice_level is not None
            or min_spice_level is not None
            or max_spice_level is not None
            or max_eta_minutes is not None
            or dish_keywords
            or exclude_desserts
        ):
            if not matching_dishes:
                continue

        sample_pool = matching_dishes if matching_dishes else dishes
        avg_prep = int(round(sum(d.prep_minutes for d in sample_pool) / len(sample_pool)))
        min_p = min(d.price for d in sample_pool)
        max_p = max(d.price for d in sample_pool)

        item = serialize_restaurant(
            r,
            user=user,
            avg_prep_minutes=avg_prep,
            min_price=min_p,
            max_price=max_p,
            matching_dish_count=len(sample_pool),
        )
        if min_eta_for_match is not None:
            item["best_dish_eta_minutes"] = min_eta_for_match
        results.append(item)

    results.sort(key=lambda x: (not x["is_open"], -x["rating"], x["estimated_eta_minutes"]))
    return results[:limit]


def get_restaurant_by_id(db: Session, restaurant_id: str, user: Optional[User] = None) -> Dict[str, Any]:
    r = db.query(Restaurant).filter(Restaurant.id == restaurant_id).first()
    if not r:
        raise CommerceError(f"Restaurant '{restaurant_id}' not found.", status_code=404, code="restaurant_not_found")
    dishes = db.query(Dish).filter(Dish.restaurant_id == r.id).all()
    avg_prep = int(round(sum(d.prep_minutes for d in dishes) / len(dishes))) if dishes else 18
    return serialize_restaurant(r, user=user, avg_prep_minutes=avg_prep)


def get_menu(
    db: Session,
    restaurant_id: str,
    user: Optional[User] = None,
    dietary_preference: Optional[str] = None,
    exclude_allergens: Optional[List[str]] = None,
    max_price: Optional[int] = None,
    min_spice_level: Optional[int] = None,
    max_spice_level: Optional[int] = None,
    dish_keywords: Optional[List[str]] = None,
    exclude_desserts: bool = False,
    apply_user_safety_filters: bool = True,
) -> Dict[str, Any]:
    r = db.query(Restaurant).filter(Restaurant.id == restaurant_id).first()
    if not r:
        raise CommerceError(f"Restaurant '{restaurant_id}' not found.", status_code=404, code="restaurant_not_found")

    effective_diet = dietary_preference if dietary_preference is not None else (
        user.diet if (user and apply_user_safety_filters) else None
    )
    effective_allergens = normalize_allergens(
        list(exclude_allergens or []) + (list(user.allergens or []) if (user and apply_user_safety_filters) else [])
    )

    dishes = db.query(Dish).filter(Dish.restaurant_id == r.id, Dish.is_available.is_(True)).order_by(Dish.id.asc()).all()
    filtered: List[Dict[str, Any]] = []
    for d in dishes:
        if effective_diet:
            ok, _ = is_diet_compatible(effective_diet, d.veg_type, d.jain_friendly, d.allergens, d.name)
            if not ok:
                continue
        if effective_allergens:
            ok, _ = is_allergen_safe(effective_allergens, d.allergens)
            if not ok:
                continue
        if max_price is not None and d.price > int(max_price):
            continue
        if min_spice_level is not None and d.spice_level < int(min_spice_level):
            continue
        if max_spice_level is not None and d.spice_level > int(max_spice_level):
            continue
        if dish_keywords and not _matches_dish_keywords(d.name, dish_keywords):
            continue
        if exclude_desserts and _is_dessert_item(d, r):
            continue
        filtered.append(serialize_dish(d, r=r, user=user))

    return {
        "restaurant": serialize_restaurant(r, user=user),
        "applied_filters": {
            "diet": normalize_diet(effective_diet) if effective_diet else None,
            "excluded_allergens": effective_allergens,
            "max_price": max_price,
        },
        "total_dishes_in_restaurant": len(dishes),
        "returned_dishes": len(filtered),
        "dishes": filtered,
    }


def view_cart(db: Session, user: User) -> Dict[str, Any]:
    rows = db.query(CartItem).filter(CartItem.user_id == user.id).order_by(CartItem.id.asc()).all()
    if not rows:
        return {
            "restaurant_id": None,
            "restaurant_name": None,
            "restaurant_is_open": None,
            "items": [],
            "item_count": 0,
            "subtotal": 0,
            "delivery_fee": 0,
            "tax": 0,
            "total": 0,
            "estimated_eta_minutes": None,
            "high_value_requires_confirmation": False,
        }

    restaurant = db.query(Restaurant).filter(Restaurant.id == rows[0].restaurant_id).first()
    u_lat, u_lng = _effective_user_location(user, restaurant.city if restaurant else user.city)
    items: List[Dict[str, Any]] = []
    subtotal = 0
    max_prep = 10
    total_qty = 0

    for row in rows:
        dish = db.query(Dish).filter(Dish.id == row.dish_id).first()
        if not dish:
            continue
        line_total = dish.price * row.quantity
        subtotal += line_total
        total_qty += row.quantity
        max_prep = max(max_prep, dish.prep_minutes)
        items.append(
            {
                "item_id": row.id,
                "restaurant_id": row.restaurant_id,
                "dish_id": dish.id,
                "dish_name": dish.name,
                "veg_type": dish.veg_type,
                "jain_friendly": dish.jain_friendly,
                "spice_level": dish.spice_level,
                "allergens": dish.allergens,
                "quantity": row.quantity,
                "unit_price": dish.price,
                "line_total": line_total,
                "prep_minutes": dish.prep_minutes,
            }
        )

    charges = _compute_charges(subtotal)
    eta_info = (
        calculate_eta_minutes(max_prep, restaurant.lat, restaurant.lng, u_lat, u_lng, restaurant.city)
        if restaurant
        else {"eta_minutes": 30}
    )

    return {
        "restaurant_id": restaurant.id if restaurant else None,
        "restaurant_name": restaurant.name if restaurant else None,
        "restaurant_is_open": bool(restaurant.is_open) if restaurant else False,
        "items": items,
        "item_count": total_qty,
        **charges,
        "estimated_eta_minutes": eta_info["eta_minutes"],
        "high_value_requires_confirmation": charges["total"] > settings.high_value_threshold_inr,
        "user_budget": user.budget,
        "exceeds_budget": bool(user.budget and charges["total"] > user.budget),
    }


def add_to_cart(
    db: Session,
    user: User,
    restaurant_id: str,
    dish_id: str,
    quantity: int = 1,
) -> Dict[str, Any]:
    if quantity < 1 or quantity > 50:
        raise CommerceError("Quantity must be between 1 and 50.", status_code=400, code="invalid_quantity")

    restaurant = db.query(Restaurant).filter(Restaurant.id == restaurant_id).first()
    if not restaurant:
        raise CommerceError(f"Restaurant '{restaurant_id}' not found.", status_code=404, code="restaurant_not_found")
    if not restaurant.is_open:
        raise CommerceError(
            f"Restaurant '{restaurant.name}' ({restaurant.id}) is currently closed and cannot accept orders.",
            status_code=400,
            code="restaurant_closed",
        )

    dish = db.query(Dish).filter(Dish.id == dish_id, Dish.restaurant_id == restaurant_id).first()
    if not dish:
        raise CommerceError(
            f"Dish '{dish_id}' not found at restaurant '{restaurant_id}'.",
            status_code=404,
            code="dish_not_found",
        )
    if not dish.is_available:
        raise CommerceError(f"Dish '{dish.name}' is currently unavailable.", status_code=400, code="dish_unavailable")

    # Enforce diet guardrails strictly in backend code
    diet_ok, diet_reason = is_diet_compatible(user.diet, dish.veg_type, dish.jain_friendly, dish.allergens, dish.name)
    if not diet_ok:
        raise CommerceError(
            f"Cannot add '{dish.name}': {diet_reason}",
            status_code=400,
            code="diet_violation",
            details={"user_diet": user.diet, "dish_veg_type": dish.veg_type, "jain_friendly": dish.jain_friendly},
        )

    # Enforce allergen guardrails strictly in backend code
    allergen_ok, allergen_reason = is_allergen_safe(user.allergens, dish.allergens)
    if not allergen_ok:
        raise CommerceError(
            f"Cannot add '{dish.name}': {allergen_reason}",
            status_code=400,
            code="allergen_violation",
            details={"user_allergens": user.allergens, "dish_allergens": dish.allergens},
        )

    # Single-restaurant cart enforcement (replace cleanly only if empty or error clearly)
    existing_items = db.query(CartItem).filter(CartItem.user_id == user.id).all()
    if existing_items and existing_items[0].restaurant_id != restaurant_id:
        raise CommerceError(
            f"Your cart already contains items from restaurant '{existing_items[0].restaurant_id}'. "
            "Clear your cart before ordering from a different restaurant.",
            status_code=409,
            code="different_restaurant",
        )

    existing = (
        db.query(CartItem)
        .filter(CartItem.user_id == user.id, CartItem.dish_id == dish_id)
        .first()
    )
    if existing:
        existing.quantity = min(50, existing.quantity + quantity)
    else:
        db.add(
            CartItem(
                user_id=user.id,
                restaurant_id=restaurant_id,
                dish_id=dish_id,
                quantity=quantity,
            )
        )

    # Any cart modification invalidates previously issued confirmations
    _invalidate_user_confirmations(db, user.id)
    db.commit()

    cart = view_cart(db, user)
    return {
        "added_item": {
            "dish_id": dish.id,
            "dish_name": dish.name,
            "restaurant_id": restaurant.id,
            "quantity_added": quantity,
            "unit_price": dish.price,
            "item_subtotal": dish.price * quantity,
        },
        "cart": cart,
    }


def update_cart_item(db: Session, user: User, item_id: int, quantity: int) -> Dict[str, Any]:
    row = db.query(CartItem).filter(CartItem.id == item_id, CartItem.user_id == user.id).first()
    if not row:
        raise CommerceError(f"Cart item '{item_id}' not found.", status_code=404, code="cart_item_not_found")

    if quantity <= 0:
        db.delete(row)
    else:
        if quantity > 50:
            raise CommerceError("Quantity cannot exceed 50.", status_code=400, code="invalid_quantity")
        row.quantity = quantity

    _invalidate_user_confirmations(db, user.id)
    db.commit()
    return view_cart(db, user)


def remove_cart_item(db: Session, user: User, item_id: int) -> Dict[str, Any]:
    row = db.query(CartItem).filter(CartItem.id == item_id, CartItem.user_id == user.id).first()
    if not row:
        raise CommerceError(f"Cart item '{item_id}' not found.", status_code=404, code="cart_item_not_found")
    db.delete(row)
    _invalidate_user_confirmations(db, user.id)
    db.commit()
    return view_cart(db, user)


def clear_cart(db: Session, user: User) -> Dict[str, Any]:
    db.query(CartItem).filter(CartItem.user_id == user.id).delete(synchronize_session=False)
    _invalidate_user_confirmations(db, user.id)
    db.commit()
    return view_cart(db, user)


def _validate_cart_items_for_order(db: Session, user: User, cart: Dict[str, Any]) -> Restaurant:
    if not cart["items"]:
        raise CommerceError("Your cart is empty.", status_code=400, code="empty_cart")

    restaurant = db.query(Restaurant).filter(Restaurant.id == cart["restaurant_id"]).first()
    if not restaurant:
        raise CommerceError("Restaurant not found.", status_code=404, code="restaurant_not_found")
    if not restaurant.is_open:
        raise CommerceError(
            f"Restaurant '{restaurant.name}' is currently closed and cannot accept orders.",
            status_code=400,
            code="restaurant_closed",
        )

    for item in cart["items"]:
        dish = db.query(Dish).filter(Dish.id == item["dish_id"]).first()
        if not dish or not dish.is_available:
            raise CommerceError(f"Dish '{item['dish_name']}' is no longer available.", status_code=400, code="dish_unavailable")
        diet_ok, diet_reason = is_diet_compatible(user.diet, dish.veg_type, dish.jain_friendly, dish.allergens, dish.name)
        if not diet_ok:
            raise CommerceError(f"Order blocked for '{dish.name}': {diet_reason}", status_code=400, code="diet_violation")
        allergen_ok, allergen_reason = is_allergen_safe(user.allergens, dish.allergens)
        if not allergen_ok:
            raise CommerceError(f"Order blocked for '{dish.name}': {allergen_reason}", status_code=400, code="allergen_violation")

    return restaurant


def preview_order(db: Session, user: User) -> Dict[str, Any]:
    cart = view_cart(db, user)
    restaurant = _validate_cart_items_for_order(db, user, cart)

    # Invalidate older unused confirmations for this user so only the latest preview is valid
    _invalidate_user_confirmations(db, user.id)

    confirmation_id = generate_confirmation_id()
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=settings.confirmation_expire_minutes)
    snap_hash = _snapshot_hash(restaurant.id, cart["items"])
    high_value = cart["total"] > settings.high_value_threshold_inr

    record = OrderConfirmation(
        id=confirmation_id,
        user_id=user.id,
        restaurant_id=restaurant.id,
        cart_snapshot_hash=snap_hash,
        items_json=cart["items"],
        subtotal=cart["subtotal"],
        delivery_fee=cart["delivery_fee"],
        tax=cart["tax"],
        total=cart["total"],
        estimated_eta_minutes=cart["estimated_eta_minutes"],
        high_value_requires_ack=high_value,
        expires_at=expires_at,
        used=False,
        invalidated=False,
    )
    db.add(record)
    db.commit()

    return {
        "confirmation_id": confirmation_id,
        "expires_at": expires_at.isoformat(),
        "restaurant_id": restaurant.id,
        "restaurant_name": restaurant.name,
        "delivery_address": user.delivery_address,
        "items": cart["items"],
        "subtotal": cart["subtotal"],
        "delivery_fee": cart["delivery_fee"],
        "tax": cart["tax"],
        "total": cart["total"],
        "estimated_eta_minutes": cart["estimated_eta_minutes"],
        "high_value_requires_confirmation": high_value,
        "high_value_threshold": settings.high_value_threshold_inr,
        "exceeds_user_budget": bool(user.budget and cart["total"] > user.budget),
        "user_budget": user.budget,
        "message": (
            f"Order total (₹{cart['total']}) exceeds ₹{settings.high_value_threshold_inr}. "
            "Additional explicit user confirmation is required before placing."
            if high_value
            else "Review the order summary and explicitly confirm to place this order."
        ),
    }


def _record_preference_memory(db: Session, user: User, order: Order) -> None:
    key = f"usual_{order.restaurant_id}"
    payload = {
        "restaurant_id": order.restaurant_id,
        "restaurant_name": order.restaurant_name,
        "items": [
            {"dish_id": i["dish_id"], "dish_name": i["dish_name"], "quantity": i["quantity"], "unit_price": i["unit_price"]}
            for i in order.items_json
        ],
        "total": order.total,
    }
    existing = (
        db.query(UserPreferenceMemory)
        .filter(UserPreferenceMemory.user_id == user.id, UserPreferenceMemory.key == key)
        .first()
    )
    if existing:
        existing.value_json = payload
        existing.source_order_id = order.id
    else:
        db.add(
            UserPreferenceMemory(
                user_id=user.id,
                key=key,
                value_json=payload,
                source_order_id=order.id,
            )
        )


def place_order(
    db: Session,
    user: User,
    confirmation_id: str,
    high_value_acknowledged: bool = False,
) -> Dict[str, Any]:
    if not confirmation_id or not confirmation_id.startswith("cfm_"):
        raise CommerceError(
            "Invalid confirmation_id format. Call preview_order first to obtain a valid confirmation_id.",
            status_code=400,
            code="invalid_confirmation_id",
        )

    conf = db.query(OrderConfirmation).filter(OrderConfirmation.id == confirmation_id).first()
    if not conf:
        raise CommerceError(
            "Confirmation ID not found. Call preview_order to generate a valid confirmation.",
            status_code=400,
            code="confirmation_not_found",
        )
    if conf.user_id != user.id:
        raise CommerceError(
            "Confirmation ID does not belong to the authenticated user.",
            status_code=403,
            code="confirmation_forbidden",
        )
    if conf.used:
        raise CommerceError(
            "Confirmation ID has already been used.",
            status_code=400,
            code="confirmation_reused",
        )
    if conf.invalidated:
        raise CommerceError(
            "Confirmation ID was invalidated because your cart changed. Call preview_order again.",
            status_code=400,
            code="confirmation_invalidated",
        )
    expires_at = conf.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < datetime.now(timezone.utc):
        raise CommerceError(
            "Confirmation ID has expired. Call preview_order again.",
            status_code=400,
            code="confirmation_expired",
        )

    # Revalidate current cart matches preview snapshot + prices + availability + diet + allergens
    cart = view_cart(db, user)
    restaurant = _validate_cart_items_for_order(db, user, cart)
    current_hash = _snapshot_hash(restaurant.id, cart["items"])
    if current_hash != conf.cart_snapshot_hash:
        conf.invalidated = True
        db.commit()
        raise CommerceError(
            "Cart contents or prices have changed since preview_order. Please preview again.",
            status_code=409,
            code="cart_changed",
        )
    if cart["total"] != conf.total:
        conf.invalidated = True
        db.commit()
        raise CommerceError(
            "Order total changed since preview_order. Please preview again.",
            status_code=409,
            code="price_changed",
        )
    if conf.high_value_requires_ack and not high_value_acknowledged:
        raise CommerceError(
            f"Order total (₹{cart['total']}) exceeds ₹{settings.high_value_threshold_inr}. "
            "Explicit high-value acknowledgement is required.",
            status_code=400,
            code="high_value_confirmation_required",
            details={"total": cart["total"], "threshold": settings.high_value_threshold_inr},
        )

    order_id = generate_order_id()
    now = datetime.now(timezone.utc)
    order = Order(
        id=order_id,
        user_id=user.id,
        restaurant_id=restaurant.id,
        restaurant_name=restaurant.name,
        confirmation_id=conf.id,
        status="PLACED",
        items_json=cart["items"],
        subtotal=cart["subtotal"],
        delivery_fee=cart["delivery_fee"],
        tax=cart["tax"],
        total=cart["total"],
        delivery_address=user.delivery_address,
        delivery_lat=user.delivery_lat,
        delivery_lng=user.delivery_lng,
        estimated_eta_minutes=cart["estimated_eta_minutes"],
        created_at=now,
        updated_at=now,
    )
    db.add(order)
    db.add(
        OrderStatusHistory(
            order_id=order_id,
            status="PLACED",
            note="Order placed and sent to restaurant.",
            timestamp=now,
        )
    )

    conf.used = True
    db.query(CartItem).filter(CartItem.user_id == user.id).delete(synchronize_session=False)
    _record_preference_memory(db, user, order)
    db.commit()
    db.refresh(order)

    return serialize_order(order)


def serialize_order(order: Order) -> Dict[str, Any]:
    return {
        "order_id": order.id,
        "restaurant_id": order.restaurant_id,
        "restaurant_name": order.restaurant_name,
        "status": order.status,
        "items": order.items_json,
        "subtotal": order.subtotal,
        "delivery_fee": order.delivery_fee,
        "tax": order.tax,
        "total": order.total,
        "delivery_address": order.delivery_address,
        "estimated_eta_minutes": order.estimated_eta_minutes,
        "created_at": order.created_at.isoformat() if order.created_at else None,
        "updated_at": order.updated_at.isoformat() if order.updated_at else None,
        "status_history": [
            {
                "status": h.status,
                "note": h.note,
                "timestamp": h.timestamp.isoformat() if h.timestamp else None,
            }
            for h in (order.history or [])
        ],
    }


def list_orders(db: Session, user: User) -> List[Dict[str, Any]]:
    orders = db.query(Order).filter(Order.user_id == user.id).order_by(Order.created_at.desc()).all()
    return [serialize_order(o) for o in orders]


def get_order(db: Session, user: User, order_id: str) -> Dict[str, Any]:
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise CommerceError(f"Order '{order_id}' not found.", status_code=404, code="order_not_found")
    if order.user_id != user.id:
        raise CommerceError("You do not have access to this order.", status_code=403, code="order_forbidden")
    return serialize_order(order)


def cancel_order(db: Session, user: User, order_id: str, reason: str = "Cancelled by user") -> Dict[str, Any]:
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise CommerceError(f"Order '{order_id}' not found.", status_code=404, code="order_not_found")
    if order.user_id != user.id:
        raise CommerceError("You do not have access to this order.", status_code=403, code="order_forbidden")
    if order.status not in CANCELLABLE_STATUSES:
        raise CommerceError(
            f"Order '{order_id}' cannot be cancelled in status '{order.status}'.",
            status_code=400,
            code="invalid_cancellation_state",
        )
    now = datetime.now(timezone.utc)
    order.status = "CANCELLED"
    order.updated_at = now
    db.add(OrderStatusHistory(order_id=order.id, status="CANCELLED", note=reason or "Cancelled by user", timestamp=now))
    db.commit()
    db.refresh(order)
    return {
        "order_id": order.id,
        "status": order.status,
        "cancelled": True,
        "reason": reason or "Cancelled by user",
        "order": serialize_order(order),
    }


def advance_order_status(db: Session, order: Order, next_status: str, note: str = "") -> bool:
    allowed = VALID_TRANSITIONS.get(order.status, set())
    if next_status not in allowed:
        return False
    now = datetime.now(timezone.utc)
    order.status = next_status
    order.updated_at = now
    db.add(OrderStatusHistory(order_id=order.id, status=next_status, note=note, timestamp=now))
    db.commit()
    return True
