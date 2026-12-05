"""Stage 7 — Optional Firebase Cloud Messaging for browser push notifications.

Firebase is strictly optional: when no service-account credentials are
configured, every function degrades to a safe no-op and the application
relies on its in-app alert banner alone. Credentials live on the backend only.
"""

from typing import List, Optional
from pathlib import Path
from sqlalchemy.orm import Session
from app.config import settings
from app.models.risk_alert import FCMDeviceToken
from app.core.logging_config import logger

_firebase_app = None
_firebase_tried = False


def fcm_configured() -> bool:
    """True only when explicitly enabled AND a credentials file is present."""
    if not settings.FCM_ENABLED:
        return False
    return bool(settings.FIREBASE_CREDENTIALS_PATH) and Path(settings.FIREBASE_CREDENTIALS_PATH).exists()


def _ensure_firebase_app():
    """Lazily initialize firebase_admin exactly once; returns None when unavailable."""
    global _firebase_app, _firebase_tried
    if _firebase_tried:
        return _firebase_app
    _firebase_tried = True
    try:
        import firebase_admin  # optional dependency
        from firebase_admin import credentials

        cred = credentials.Certificate(settings.FIREBASE_CREDENTIALS_PATH)
        _firebase_app = firebase_admin.initialize_app(cred)
        logger.info("Firebase Cloud Messaging initialized (push notifications active).")
    except Exception as exc:  # missing package, bad key file, etc.
        logger.warning(f"Firebase unavailable ({exc}). Continuing with in-app alerts only.")
        _firebase_app = None
    return _firebase_app


def register_device_token(db: Session, token: str, location_id: Optional[int] = None) -> bool:
    """Stores a browser push token. Returns False when Firebase is not configured."""
    if not fcm_configured():
        return False
    existing = db.query(FCMDeviceToken).filter(FCMDeviceToken.token == token).first()
    if existing:
        existing.location_id = location_id
    else:
        db.add(FCMDeviceToken(token=token, location_id=location_id))
    db.commit()
    return True


def _all_tokens(db: Session) -> List[str]:
    return [row.token for row in db.query(FCMDeviceToken.token).all()]


def dispatch_push_to_all(db: Session, title: str, body: str) -> int:
    """Best-effort multicast. Returns number of tokens accepted by FCM (0 when unconfigured)."""
    if not fcm_configured():
        logger.info(f"FCM not configured — push skipped for '{title}'. In-app alert still delivered.")
        return 0
    if _ensure_firebase_app() is None:
        return 0
    tokens = _all_tokens(db)
    if not tokens:
        return 0
    try:
        from firebase_admin import messaging

        message = messaging.MulticastMessage(
            tokens=tokens,
            notification=messaging.Notification(title=title, body=body),
        )
        response = messaging.send_each_for_multicast(message)
        logger.info(f"FCM multicast sent: {response.success_count}/{len(tokens)} succeeded.")
        return response.success_count
    except Exception as exc:
        logger.error(f"FCM dispatch failed: {exc}")
        return 0
