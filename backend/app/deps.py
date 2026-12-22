from typing import Optional
from fastapi import Depends, Header, HTTPException, Query
from sqlalchemy.orm import Session

from backend.app.database import get_db
from backend.app.models import User
from backend.app.security import resolve_user_from_token


def extract_bearer_token(authorization: Optional[str]) -> Optional[str]:
    if not authorization:
        return None
    parts = authorization.strip().split(" ", 1)
    if len(parts) == 2 and parts[0].lower() == "bearer":
        return parts[1].strip()
    return None


def get_current_user(
    authorization: Optional[str] = Header(default=None),
    token: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> User:
    raw = extract_bearer_token(authorization) or token
    if not raw:
        raise HTTPException(status_code=401, detail="Missing Bearer authentication token.")
    user = resolve_user_from_token(db, raw)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid or expired authentication token.")
    return user


def get_optional_user(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
) -> Optional[User]:
    raw = extract_bearer_token(authorization)
    if not raw:
        return None
    return resolve_user_from_token(db, raw)
