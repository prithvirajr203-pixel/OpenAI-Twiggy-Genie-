import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy.orm import Session

from backend.app.config import get_settings
from backend.app.models import AuthToken, User

settings = get_settings()

PBKDF2_ITERATIONS = 120_000


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        algo, iters_str, salt, hex_digest = stored_hash.split("$", 3)
        if algo != "pbkdf2_sha256":
            return False
        dk = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            salt.encode("utf-8"),
            int(iters_str),
        )
        return hmac.compare_digest(dk.hex(), hex_digest)
    except Exception:
        return False


def hash_token(token: str) -> str:
    return hashlib.sha256(f"{settings.secret_key}:{token}".encode("utf-8")).hexdigest()


def issue_token(db: Session, user: User) -> str:
    raw_token = f"twg_{secrets.token_urlsafe(32)}"
    token_hash = hash_token(raw_token)
    expires_at = datetime.now(timezone.utc) + timedelta(hours=settings.token_expire_hours)
    db.add(
        AuthToken(
            token_hash=token_hash,
            user_id=user.id,
            expires_at=expires_at,
            revoked=False,
        )
    )
    db.commit()
    return raw_token


def revoke_token(db: Session, raw_token: str) -> bool:
    token_hash = hash_token(raw_token)
    record = db.query(AuthToken).filter(AuthToken.token_hash == token_hash).first()
    if not record:
        return False
    record.revoked = True
    db.commit()
    return True


def resolve_user_from_token(db: Session, raw_token: str) -> Optional[User]:
    if not raw_token:
        return None
    token_hash = hash_token(raw_token.strip())
    record = (
        db.query(AuthToken)
        .filter(AuthToken.token_hash == token_hash, AuthToken.revoked.is_(False))
        .first()
    )
    if not record:
        return None
    expires_at = record.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < datetime.now(timezone.utc):
        return None
    return db.query(User).filter(User.id == record.user_id).first()


def generate_confirmation_id() -> str:
    return f"cfm_{secrets.token_urlsafe(24)}"


def generate_order_id() -> str:
    return f"ORD-{secrets.token_hex(4).upper()}"


def generate_user_id() -> str:
    return f"usr_{secrets.token_hex(8)}"


def generate_session_id() -> str:
    return f"chat_{secrets.token_hex(8)}"
