import secrets
from typing import Optional
from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy.orm import Session

from backend.app.database import get_db
from backend.app.deps import extract_bearer_token, get_current_user
from backend.app.models import User
from backend.app.schemas import (
    AuthResponse,
    EvalTokenRequest,
    EvalTokenResponse,
    LoginRequest,
    ProfileResponse,
    ProfileUpdateRequest,
    SignupRequest,
)
from backend.app.security import (
    generate_user_id,
    hash_password,
    issue_token,
    revoke_token,
    verify_password,
)
from backend.app.services.eta import get_city_center, resolve_city_from_coords
from backend.app.services.guardrails import normalize_allergens, normalize_diet

router = APIRouter(tags=["auth"])


def _to_profile(user: User) -> ProfileResponse:
    return ProfileResponse(
        id=user.id,
        name=user.name,
        email=user.email,
        delivery_address=user.delivery_address,
        delivery_lat=user.delivery_lat,
        delivery_lng=user.delivery_lng,
        city=user.city,
        diet=user.diet,
        allergens=list(user.allergens or []),
        budget=user.budget,
        created_at=user.created_at,
    )


@router.post("/api/auth/signup", response_model=AuthResponse, status_code=201)
def signup(payload: SignupRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=409, detail="An account with this email already exists.")
    lat, lng = get_city_center(payload.city)
    user = User(
        id=generate_user_id(),
        name=payload.name.strip(),
        email=email,
        password_hash=hash_password(payload.password),
        delivery_address=payload.delivery_address.strip() or f"City Center, {payload.city}",
        delivery_lat=lat,
        delivery_lng=lng,
        city=payload.city.strip(),
        diet=normalize_diet(payload.diet),
        allergens=normalize_allergens(payload.allergens),
        budget=payload.budget,
        is_eval=False,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    token = issue_token(db, user)
    return AuthResponse(token=token, user=_to_profile(user))


@router.post("/api/auth/login", response_model=AuthResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    token = issue_token(db, user)
    return AuthResponse(token=token, user=_to_profile(user))


@router.post("/api/auth/logout")
def logout(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    raw = extract_bearer_token(authorization)
    if raw:
        revoke_token(db, raw)
    return {"logged_out": True}


@router.get("/api/profile", response_model=ProfileResponse)
def get_profile(user: User = Depends(get_current_user)):
    return _to_profile(user)


@router.put("/api/profile", response_model=ProfileResponse)
def update_profile(
    payload: ProfileUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.name is not None:
        user.name = payload.name.strip()
    if payload.delivery_address is not None:
        user.delivery_address = payload.delivery_address.strip()
    if payload.city is not None:
        user.city = payload.city.strip()
        lat, lng = get_city_center(user.city)
        user.delivery_lat = lat
        user.delivery_lng = lng
    if payload.delivery_lat is not None and payload.delivery_lng is not None:
        resolved_city, dist_km = resolve_city_from_coords(payload.delivery_lat, payload.delivery_lng)
        if not resolved_city:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Coordinates ({payload.delivery_lat:.4f}, {payload.delivery_lng:.4f}) are ~{dist_km} km from the nearest "
                    "Twiggy Genie city. Please select one of: Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune."
                ),
            )
        user.delivery_lat = payload.delivery_lat
        user.delivery_lng = payload.delivery_lng
        if payload.city is None:
            user.city = resolved_city
            if payload.delivery_address is None:
                user.delivery_address = f"Current GPS Location, {resolved_city}"
    if payload.diet is not None:
        user.diet = normalize_diet(payload.diet)
    if payload.allergens is not None:
        user.allergens = normalize_allergens(payload.allergens)
    if payload.budget is not None:
        user.budget = payload.budget
    db.commit()
    db.refresh(user)
    return _to_profile(user)


@router.post("/api/eval/token", response_model=EvalTokenResponse)
def create_eval_token(payload: EvalTokenRequest, db: Session = Depends(get_db)):
    """CRITICAL AUTOMATED TEST CONTRACT.

    Creates a fresh isolated user with the supplied diet/allergens/city/budget profile
    and returns a valid bearer token accepted by both the Commerce API and /mcp.
    """
    uid = generate_user_id()
    short = secrets.token_hex(4)
    lat, lng = get_city_center(payload.city)
    user = User(
        id=uid,
        name=f"Eval User {short}",
        email=f"eval-{uid}@twiggy.eval",
        password_hash=hash_password(secrets.token_urlsafe(16)),
        delivery_address=f"City Center, {payload.city.strip()}",
        delivery_lat=lat,
        delivery_lng=lng,
        city=payload.city.strip(),
        diet=normalize_diet(payload.diet),
        allergens=normalize_allergens(payload.allergens),
        budget=int(payload.budget),
        is_eval=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    token = issue_token(db, user)
    return EvalTokenResponse(token=token)
