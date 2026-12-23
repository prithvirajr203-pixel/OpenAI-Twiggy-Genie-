import json
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from backend.app.database import SessionLocal, get_db
from backend.app.deps import get_current_user
from backend.app.models import ChatMessage, ChatSession, User, UserPreferenceMemory
from backend.app.schemas import ChatRequest, MemoryUpsertRequest
from backend.app.security import generate_session_id
from backend.app.services import commerce
from backend.app.services.agent import run_genie_agent

router = APIRouter(prefix="/api", tags=["chat"])


@router.get("/chat/sessions")
def list_sessions(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = (
        db.query(ChatSession)
        .filter(ChatSession.user_id == user.id)
        .order_by(ChatSession.updated_at.desc())
        .all()
    )
    return {
        "sessions": [
            {
                "id": s.id,
                "title": s.title,
                "created_at": s.created_at.isoformat() if s.created_at else None,
                "updated_at": s.updated_at.isoformat() if s.updated_at else None,
            }
            for s in rows
        ]
    }


@router.get("/chat/sessions/{session_id}")
def get_session(session_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    s = db.query(ChatSession).filter(ChatSession.id == session_id, ChatSession.user_id == user.id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Chat session not found.")
    return {
        "id": s.id,
        "title": s.title,
        "messages": [
            {
                "id": m.id,
                "role": m.role,
                "content": m.content,
                "tool_calls": m.tool_calls_json or [],
                "created_at": m.created_at.isoformat() if m.created_at else None,
            }
            for m in s.messages
        ],
    }


@router.post("/chat/stream")
def chat_stream(payload: ChatRequest, user: User = Depends(get_current_user)):
    """Stream Genie AI responses and real MCP tool execution traces over SSE."""
    user_id = user.id
    session_id = payload.session_id
    user_message = payload.message.strip()

    def event_stream():
        db = SessionLocal()
        try:
            u = db.query(User).filter(User.id == user_id).first()
            if not u:
                yield f"event: error\ndata: {json.dumps({'message': 'User not found'})}\n\n"
                return

            # Synchronize active frontend location selection if provided
            if payload.delivery_lat is not None and payload.delivery_lng is not None:
                from backend.app.services.eta import resolve_city_from_coords
                resolved, _ = resolve_city_from_coords(payload.delivery_lat, payload.delivery_lng)
                if resolved:
                    u.delivery_lat = payload.delivery_lat
                    u.delivery_lng = payload.delivery_lng
                    if not payload.city:
                        u.city = resolved
                    db.commit()
            elif payload.city is not None and payload.city.strip():
                u.city = payload.city.strip()
                db.commit()

            if session_id:
                session = db.query(ChatSession).filter(ChatSession.id == session_id, ChatSession.user_id == u.id).first()
            else:
                session = None
            if not session:
                title = user_message[:48] + ("..." if len(user_message) > 48 else "")
                session = ChatSession(id=generate_session_id(), user_id=u.id, title=title)
                db.add(session)
                db.commit()
                db.refresh(session)

            history = [{"role": m.role, "content": m.content} for m in session.messages[-10:]]
            db.add(ChatMessage(session_id=session.id, role="user", content=user_message))
            db.commit()

            yield f"event: session\ndata: {json.dumps({'session_id': session.id, 'title': session.title})}\n\n"

            emitted_events = []

            def emit_hook(event_name: str, data: dict):
                emitted_events.append((event_name, data))

            result = run_genie_agent(db=db, user=u, message=user_message, history=history, emit=emit_hook)

            for ev_name, ev_data in emitted_events:
                yield f"event: {ev_name}\ndata: {json.dumps(ev_data)}\n\n"

            reply = result.get("reply", "")
            # Stream reply in readable chunks
            chunk_size = 64
            for idx in range(0, len(reply), chunk_size):
                yield f"event: token\ndata: {json.dumps({'text': reply[idx:idx + chunk_size]})}\n\n"

            db.add(
                ChatMessage(
                    session_id=session.id,
                    role="assistant",
                    content=reply,
                    tool_calls_json=result.get("tool_events", []),
                )
            )
            db.commit()

            live_cart = commerce.view_cart(db, u)
            yield f"event: done\ndata: {json.dumps({'session_id': session.id, 'mode': result.get('mode'), 'model': result.get('model_name'), 'latency_ms': result.get('latency_ms'), 'tool_events': result.get('tool_events', []), 'recommended_restaurants': result.get('recommended_restaurants', []), 'recommended_dishes': result.get('recommended_dishes', []), 'pending_confirmation': result.get('pending_confirmation'), 'cart': live_cart})}\n\n"
        finally:
            db.close()

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.get("/memory")
def list_memories(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(UserPreferenceMemory).filter(UserPreferenceMemory.user_id == user.id).all()
    return {
        "memories": [
            {"id": m.id, "key": m.key, "value": m.value_json, "source_order_id": m.source_order_id}
            for m in rows
        ]
    }


@router.put("/memory")
def upsert_memory(
    payload: MemoryUpsertRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    existing = (
        db.query(UserPreferenceMemory)
        .filter(UserPreferenceMemory.user_id == user.id, UserPreferenceMemory.key == payload.key)
        .first()
    )
    if existing:
        existing.value_json = payload.value
    else:
        db.add(UserPreferenceMemory(user_id=user.id, key=payload.key, value_json=payload.value))
    db.commit()
    return {"saved": True, "key": payload.key, "value": payload.value}


@router.delete("/memory/{memory_id}")
def delete_memory(memory_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    row = (
        db.query(UserPreferenceMemory)
        .filter(UserPreferenceMemory.id == memory_id, UserPreferenceMemory.user_id == user.id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Memory entry not found.")
    db.delete(row)
    db.commit()
    return {"deleted": True}
