import asyncio
import json
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from backend.app.database import SessionLocal, get_db
from backend.app.deps import get_current_user
from backend.app.models import User
from backend.app.schemas import OrderCancelRequest, OrderPlaceRequest, OrderPreviewRequest
from backend.app.services import commerce

router = APIRouter(prefix="/api/orders", tags=["orders"])


@router.post("/preview")
def preview_order(
    _payload: Optional[OrderPreviewRequest] = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return commerce.preview_order(db, user)
    except commerce.CommerceError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail={"error": exc.code, "message": exc.message, "details": exc.details},
        )


@router.post("", status_code=201)
def place_order(
    payload: OrderPlaceRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return commerce.place_order(
            db=db,
            user=user,
            confirmation_id=payload.confirmation_id,
            high_value_acknowledged=payload.high_value_acknowledged,
        )
    except commerce.CommerceError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail={"error": exc.code, "message": exc.message, "details": exc.details},
        )


@router.get("")
def list_orders(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    orders = commerce.list_orders(db, user)
    return {"count": len(orders), "orders": orders}


@router.get("/{order_id}")
def get_order(
    order_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return commerce.get_order(db, user, order_id)
    except commerce.CommerceError as exc:
        raise HTTPException(status_code=exc.status_code, detail={"error": exc.code, "message": exc.message})


@router.post("/{order_id}/cancel")
def cancel_order(
    order_id: str,
    payload: Optional[OrderCancelRequest] = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        reason = payload.reason if payload and payload.reason else "Cancelled by user"
        return commerce.cancel_order(db, user, order_id, reason=reason)
    except commerce.CommerceError as exc:
        raise HTTPException(status_code=exc.status_code, detail={"error": exc.code, "message": exc.message})


@router.get("/{order_id}/stream")
async def stream_order_status(order_id: str, user: User = Depends(get_current_user)):
    """SSE stream pushing real-time order lifecycle updates."""
    user_id = user.id

    async def event_gen():
        last_status = None
        last_len = -1
        for _ in range(90):  # up to ~4.5 minutes per connection
            db = SessionLocal()
            try:
                u = db.query(User).filter(User.id == user_id).first()
                if not u:
                    break
                data = commerce.get_order(db, u, order_id)
            except commerce.CommerceError as exc:
                yield f"event: error\ndata: {json.dumps({'error': exc.code, 'message': exc.message})}\n\n"
                break
            finally:
                db.close()

            status = data["status"]
            hist_len = len(data["status_history"])
            if status != last_status or hist_len != last_len:
                yield f"event: status\ndata: {json.dumps(data)}\n\n"
                last_status = status
                last_len = hist_len
            if status in {"DELIVERED", "CANCELLED"}:
                break
            await asyncio.sleep(3)

    return StreamingResponse(
        event_gen(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
