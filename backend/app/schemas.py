from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field, field_validator


ALLOWED_DIETS = {"veg", "jain", "eggetarian", "nonveg"}


def normalize_diet_value(v: str) -> str:
    val = (v or "").strip().lower()
    if val in {"vegetarian", "pure_veg", "pure veg"}:
        val = "veg"
    elif val in {"non-veg", "non_veg", "non veg", "nonvegetarian"}:
        val = "nonveg"
    elif val in {"egg", "eggeterian", "ovo-vegetarian"}:
        val = "eggetarian"
    if val not in ALLOWED_DIETS:
        raise ValueError(f"diet must be one of {sorted(ALLOWED_DIETS)}")
    return val


class SignupRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=6, max_length=128)
    delivery_address: str = Field(default="MG Road, Bengaluru", max_length=500)
    city: str = Field(default="Bengaluru", max_length=80)
    diet: str = Field(default="veg")
    allergens: List[str] = Field(default_factory=list)
    budget: int = Field(default=500, ge=0, le=50000)

    @field_validator("diet")
    @classmethod
    def validate_diet(cls, v: str) -> str:
        return normalize_diet_value(v)


class LoginRequest(BaseModel):
    email: str
    password: str


class EvalTokenRequest(BaseModel):
    diet: Literal["veg", "jain", "eggetarian", "nonveg"]
    allergens: List[str] = Field(default_factory=list)
    city: str = Field(default="Bengaluru", min_length=1, max_length=80)
    budget: int = Field(default=500, ge=0, le=100000)


class EvalTokenResponse(BaseModel):
    token: str


class ProfileResponse(BaseModel):
    id: str
    name: str
    email: str
    delivery_address: str
    delivery_lat: Optional[float] = None
    delivery_lng: Optional[float] = None
    city: str
    diet: str
    allergens: List[str]
    budget: int
    created_at: datetime


class ProfileUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    delivery_address: Optional[str] = Field(default=None, max_length=500)
    delivery_lat: Optional[float] = Field(default=None, ge=-90, le=90)
    delivery_lng: Optional[float] = Field(default=None, ge=-180, le=180)
    city: Optional[str] = Field(default=None, max_length=80)
    diet: Optional[str] = None
    allergens: Optional[List[str]] = None
    budget: Optional[int] = Field(default=None, ge=0, le=100000)

    @field_validator("diet")
    @classmethod
    def validate_diet(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        return normalize_diet_value(v)


class AuthResponse(BaseModel):
    token: str
    user: ProfileResponse


class CartItemAddRequest(BaseModel):
    restaurant_id: str = Field(..., min_length=1)
    dish_id: str = Field(..., min_length=1)
    quantity: int = Field(default=1, ge=1, le=50)


class CartItemUpdateRequest(BaseModel):
    quantity: int = Field(..., ge=0, le=50)


class OrderPreviewRequest(BaseModel):
    delivery_address: Optional[str] = None


class OrderPlaceRequest(BaseModel):
    confirmation_id: str = Field(..., min_length=4)
    high_value_acknowledged: bool = False


class OrderCancelRequest(BaseModel):
    reason: Optional[str] = "Cancelled by user"


class ChatRequest(BaseModel):
    session_id: Optional[str] = None
    message: str = Field(..., min_length=1, max_length=4000)
    city: Optional[str] = Field(default=None, max_length=80)
    delivery_lat: Optional[float] = Field(default=None, ge=-90, le=90)
    delivery_lng: Optional[float] = Field(default=None, ge=-180, le=180)


class MemoryUpsertRequest(BaseModel):
    key: str = Field(..., min_length=1, max_length=120)
    value: Any
