from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from backend.app.database import get_db
from backend.app.deps import get_optional_user
from backend.app.models import Restaurant, User
from backend.app.services import commerce

router = APIRouter(prefix="/api/restaurants", tags=["restaurants"])


@router.get("/search")
def search_restaurants(
    city: Optional[str] = Query(default=None),
    cuisine: Optional[str] = Query(default=None),
    diet: Optional[str] = Query(default=None),
    max_price: Optional[int] = Query(default=None, ge=0),
    min_rating: Optional[float] = Query(default=None, ge=0, le=5),
    max_eta: Optional[int] = Query(default=None, ge=5),
    spice_level: Optional[int] = Query(default=None, ge=0, le=5),
    max_spice_level: Optional[int] = Query(default=None, ge=0, le=5),
    allergens: Optional[str] = Query(default=None, description="Comma-separated allergens to exclude"),
    only_open: bool = Query(default=False),
    q: Optional[str] = Query(default=None),
    limit: int = Query(default=30, ge=1, le=120),
    user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    excl: List[str] = [a.strip() for a in allergens.split(",") if a.strip()] if allergens else []
    items = commerce.search_restaurants(
        db=db,
        user=user,
        city=city,
        cuisine=cuisine,
        dietary_preference=diet,
        max_price=max_price,
        min_rating=min_rating,
        max_eta_minutes=max_eta,
        spice_level=spice_level,
        max_spice_level=max_spice_level,
        exclude_allergens=excl,
        only_open=only_open,
        query=q,
        limit=limit,
    )
    return {"count": len(items), "restaurants": items}


@router.get("")
def list_restaurants(
    city: Optional[str] = Query(default=None),
    cuisine: Optional[str] = Query(default=None),
    only_open: bool = Query(default=False),
    limit: int = Query(default=120, ge=1, le=120),
    user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    q = db.query(Restaurant)
    if city and city.lower() not in {"all", "any"}:
        q = q.filter(Restaurant.city.ilike(city.strip()))
    if cuisine and cuisine.lower() not in {"all", "any"}:
        q = q.filter(Restaurant.cuisine.ilike(f"%{cuisine.strip()}%"))
    if only_open:
        q = q.filter(Restaurant.is_open.is_(True))
    rows = q.order_by(Restaurant.id.asc()).limit(limit).all()
    items = [commerce.serialize_restaurant(r, user=user) for r in rows]
    return {"count": len(items), "restaurants": items}


@router.get("/{restaurant_id}")
def get_restaurant(
    restaurant_id: str,
    user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    try:
        return commerce.get_restaurant_by_id(db, restaurant_id, user=user)
    except commerce.CommerceError as exc:
        raise HTTPException(status_code=exc.status_code, detail={"error": exc.code, "message": exc.message})


@router.get("/{restaurant_id}/menu")
def get_menu(
    restaurant_id: str,
    diet: Optional[str] = Query(default=None),
    allergens: Optional[str] = Query(default=None),
    max_price: Optional[int] = Query(default=None, ge=0),
    apply_profile: bool = Query(default=True),
    user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    excl: List[str] = [a.strip() for a in allergens.split(",") if a.strip()] if allergens else []
    try:
        return commerce.get_menu(
            db=db,
            restaurant_id=restaurant_id,
            user=user,
            dietary_preference=diet,
            exclude_allergens=excl,
            max_price=max_price,
            apply_user_safety_filters=apply_profile,
        )
    except commerce.CommerceError as exc:
        raise HTTPException(status_code=exc.status_code, detail={"error": exc.code, "message": exc.message})
