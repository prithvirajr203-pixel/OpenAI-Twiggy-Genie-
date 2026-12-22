from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.app.database import get_db
from backend.app.deps import get_current_user
from backend.app.models import User
from backend.app.schemas import CartItemAddRequest, CartItemUpdateRequest
from backend.app.services import commerce

router = APIRouter(prefix="/api/cart", tags=["cart"])


@router.get("")
def get_cart(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return commerce.view_cart(db, user)


@router.post("/items", status_code=201)
def add_item(
    payload: CartItemAddRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return commerce.add_to_cart(
            db=db,
            user=user,
            restaurant_id=payload.restaurant_id,
            dish_id=payload.dish_id,
            quantity=payload.quantity,
        )
    except commerce.CommerceError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail={"error": exc.code, "message": exc.message, "details": exc.details},
        )


@router.put("/items/{item_id}")
def update_item(
    item_id: int,
    payload: CartItemUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return commerce.update_cart_item(db, user, item_id, payload.quantity)
    except commerce.CommerceError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail={"error": exc.code, "message": exc.message},
        )


@router.delete("/items/{item_id}")
def delete_item(
    item_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return commerce.remove_cart_item(db, user, item_id)
    except commerce.CommerceError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail={"error": exc.code, "message": exc.message},
        )


@router.delete("")
def clear_user_cart(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return commerce.clear_cart(db, user)
