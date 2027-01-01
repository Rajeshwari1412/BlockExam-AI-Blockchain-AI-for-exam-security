from typing import List, Optional
import hashlib
import json
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from pydantic import BaseModel
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.rate_limiter import login_rate_limiter
from app.core.security import verify_password, get_password_hash, create_access_token, decode_access_token
from app.core.totp import generate_totp_secret, verify_totp_code, build_otpauth_uri
from app.models import User, BehaviorProfile, UserMFAConfig, RefreshToken, LoginHistory
from app.schemas.user import (
    UserCreate,
    UserOut,
    Token,
    UserLogin,
    MFAStatusResponse,
    MFASetupResponse,
    MFAVerifyRequest,
    RefreshTokenRequest,
    LoginHistoryOut,
)

router = APIRouter(prefix="/auth", tags=["Authentication & RBAC"])

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/token")
optional_oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/token", auto_error=False)

REFRESH_TOKEN_DAYS = 7


class UserStatusUpdate(BaseModel):
    is_suspended: bool
    is_active: Optional[bool] = None


def _hash_refresh_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def _issue_refresh_token(db: Session, user_id: str) -> str:
    raw = secrets.token_urlsafe(48)
    record = RefreshToken(
        user_id=user_id,
        token_hash=_hash_refresh_token(raw),
        revoked=False,
        expires_at=datetime.now(timezone.utc) + timedelta(days=REFRESH_TOKEN_DAYS),
    )
    db.add(record)
    db.commit()
    return raw


def _record_login(
    db: Session,
    email: str,
    request: Request,
    success: bool,
    user_id: Optional[str] = None,
    failure_reason: Optional[str] = None,
) -> None:
    ip = request.client.host if request and request.client else "127.0.0.1"
    ua = (request.headers.get("user-agent", "") if request else "")[:250]
    db.add(LoginHistory(
        user_id=user_id,
        email=email,
        ip_address=ip,
        user_agent=ua,
        success=success,
        failure_reason=failure_reason,
    ))
    db.commit()


def _rate_key(email: str, request: Request) -> str:
    ip = request.client.host if request and request.client else "local"
    return f"{email.strip().lower()}|{ip}"


def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)) -> User:
    payload = decode_access_token(token)
    if not payload or not payload.get("sub"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
    user = db.query(User).filter(User.id == payload.get("sub")).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    if user.is_suspended:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is suspended for security review")
    return user


def get_optional_user(
    token: Optional[str] = Depends(optional_oauth2_scheme),
    db: Session = Depends(get_db),
) -> Optional[User]:
    if not token:
        return None
    payload = decode_access_token(token)
    if not payload or not payload.get("sub"):
        return None
    user = db.query(User).filter(User.id == payload.get("sub")).first()
    if not user or user.is_suspended:
        return None
    return user


def require_roles(*allowed_roles: str):
    """Enforces server-side Role-Based Access Control (RBAC) on FastAPI routes."""
    def _checker(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=(
                    f"Access denied. Role '{current_user.role}' is not permitted for this action. "
                    f"Allowed roles: {', '.join(allowed_roles)}"
                ),
            )
        return current_user
    return _checker


def _authenticate_and_issue(
    db: Session,
    email: str,
    password: str,
    totp_code: Optional[str],
    request: Request,
    include_www_auth: bool = False,
):
    rk = _rate_key(email, request)
    if login_rate_limiter.is_blocked(rk):
        _record_login(db, email, request, success=False, failure_reason="RATE_LIMITED")
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many failed login attempts. Please wait a minute before trying again.",
        )

    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(password, user.hashed_password):
        login_rate_limiter.record_failure(rk)
        _record_login(db, email, request, success=False, user_id=user.id if user else None, failure_reason="BAD_CREDENTIALS")
        headers = {"WWW-Authenticate": "Bearer"} if include_www_auth else None
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers=headers,
        )

    if user.is_suspended:
        _record_login(db, email, request, success=False, user_id=user.id, failure_reason="ACCOUNT_SUSPENDED")
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is suspended")

    mfa_cfg = db.query(UserMFAConfig).filter(UserMFAConfig.user_id == user.id).first()
    if mfa_cfg and mfa_cfg.is_enabled:
        if not totp_code or not verify_totp_code(mfa_cfg.totp_secret, totp_code):
            login_rate_limiter.record_failure(rk)
            _record_login(db, email, request, success=False, user_id=user.id, failure_reason="MFA_REQUIRED")
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="MFA_REQUIRED: Valid 6-digit TOTP authenticator code required",
            )

    login_rate_limiter.clear(rk)
    _record_login(db, email, request, success=True, user_id=user.id)

    access_token = create_access_token(subject=user.id, role=user.role)
    refresh_token = _issue_refresh_token(db, user.id)
    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "user": user,
    }


@router.post("/token", response_model=Token)
def login_for_access_token(
    request: Request,
    form_data: OAuth2PasswordRequestForm = Depends(),
    x_totp_code: Optional[str] = Header(default=None, alias="X-TOTP-Code"),
    db: Session = Depends(get_db),
):
    return _authenticate_and_issue(
        db=db,
        email=form_data.username,
        password=form_data.password,
        totp_code=x_totp_code,
        request=request,
        include_www_auth=True,
    )


@router.post("/login", response_model=Token)
def login_json(request: Request, body: UserLogin, db: Session = Depends(get_db)):
    return _authenticate_and_issue(
        db=db,
        email=body.email,
        password=body.password,
        totp_code=body.totp_code,
        request=request,
    )


@router.post("/refresh", response_model=Token)
def rotate_refresh_token(body: RefreshTokenRequest, db: Session = Depends(get_db)):
    token_hash = _hash_refresh_token(body.refresh_token)
    record = db.query(RefreshToken).filter(RefreshToken.token_hash == token_hash).first()

    if not record or record.revoked:
        if record and record.revoked:
            # Refresh token reuse detected — revoke all active tokens for that user
            db.query(RefreshToken).filter(
                RefreshToken.user_id == record.user_id,
                RefreshToken.revoked == False,
            ).update({"revoked": True})
            db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or revoked refresh token",
        )

    expires_at = record.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < datetime.now(timezone.utc):
        record.revoked = True
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token has expired",
        )

    user = db.query(User).filter(User.id == record.user_id).first()
    if not user or user.is_suspended:
        record.revoked = True
        db.commit()
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account unavailable")

    new_raw = secrets.token_urlsafe(48)
    new_hash = _hash_refresh_token(new_raw)
    record.revoked = True
    record.replaced_by_hash = new_hash
    db.add(RefreshToken(
        user_id=user.id,
        token_hash=new_hash,
        revoked=False,
        expires_at=datetime.now(timezone.utc) + timedelta(days=REFRESH_TOKEN_DAYS),
    ))
    db.commit()

    return {
        "access_token": create_access_token(subject=user.id, role=user.role),
        "refresh_token": new_raw,
        "token_type": "bearer",
        "user": user,
    }


@router.post("/logout")
def logout(
    body: Optional[RefreshTokenRequest] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if body and body.refresh_token:
        token_hash = _hash_refresh_token(body.refresh_token)
        rec = db.query(RefreshToken).filter(
            RefreshToken.token_hash == token_hash,
            RefreshToken.user_id == current_user.id,
        ).first()
        if rec:
            rec.revoked = True
            db.commit()
    return {"success": True, "message": "Signed out and refresh token revoked."}


@router.get("/login-history", response_model=List[LoginHistoryOut])
def get_login_history(
    limit: int = Query(50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(LoginHistory)
    if current_user.role not in ("Super Admin", "Security Analyst"):
        q = q.filter(LoginHistory.user_id == current_user.id)
    return q.order_by(desc(LoginHistory.timestamp)).limit(limit).all()


@router.get("/me", response_model=UserOut)
def read_current_user(current_user: User = Depends(get_current_user)):
    return current_user


@router.get("/users", response_model=List[UserOut])
def list_users(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Super Admin", "Security Analyst", "Exam Admin")),
):
    return db.query(User).all()


@router.patch("/users/{user_id}/status", response_model=UserOut)
def update_user_status(
    user_id: str,
    body: UserStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Super Admin")),
):
    if user_id == current_user.id and body.is_suspended:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Super Admins cannot suspend their own account.",
        )
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    user.is_suspended = body.is_suspended
    user.is_active = body.is_active if body.is_active is not None else (not body.is_suspended)
    if body.is_suspended:
        db.query(RefreshToken).filter(
            RefreshToken.user_id == user.id,
            RefreshToken.revoked == False,
        ).update({"revoked": True})
    db.commit()
    db.refresh(user)
    return user


@router.post("/register", response_model=UserOut)
def register_user(
    user_in: UserCreate,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    if user_in.role != "Candidate":
        if current_user is None or current_user.role != "Super Admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only a Super Admin can register privileged staff accounts.",
            )

    existing = db.query(User).filter(User.email == user_in.email).first()
    if existing:
        raise HTTPException(status_code=400, detail="User with this email already exists")

    user = User(
        email=user_in.email,
        full_name=user_in.full_name,
        role=user_in.role,
        department=user_in.department,
        hashed_password=get_password_hash(user_in.password),
        is_active=True,
        is_suspended=False,
    )
    db.add(user)
    db.flush()

    db.add(BehaviorProfile(
        user_id=user.id,
        typical_login_start_hour=9,
        typical_login_end_hour=18,
        known_ips_json=json.dumps([]),
        known_devices_json=json.dumps([]),
    ))
    db.commit()
    db.refresh(user)
    return user


@router.get("/mfa/status", response_model=MFAStatusResponse)
def get_mfa_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cfg = db.query(UserMFAConfig).filter(UserMFAConfig.user_id == current_user.id).first()
    return {
        "mfa_enabled": bool(cfg and cfg.is_enabled),
        "verified_at": cfg.verified_at if cfg else None,
    }


@router.post("/mfa/setup", response_model=MFASetupResponse)
def setup_mfa_totp(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    secret = generate_totp_secret()
    cfg = db.query(UserMFAConfig).filter(UserMFAConfig.user_id == current_user.id).first()
    if cfg:
        cfg.totp_secret = secret
        cfg.is_enabled = False
        cfg.verified_at = None
    else:
        cfg = UserMFAConfig(
            user_id=current_user.id,
            totp_secret=secret,
            is_enabled=False,
        )
        db.add(cfg)
    db.commit()

    return {
        "secret": secret,
        "otpauth_uri": build_otpauth_uri(secret, current_user.email),
        "mfa_enabled": False,
    }


@router.post("/mfa/verify", response_model=MFAStatusResponse)
def verify_and_enable_mfa(
    req: MFAVerifyRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cfg = db.query(UserMFAConfig).filter(UserMFAConfig.user_id == current_user.id).first()
    if not cfg:
        raise HTTPException(status_code=400, detail="MFA setup not initiated")

    if not verify_totp_code(cfg.totp_secret, req.code):
        raise HTTPException(status_code=400, detail="Invalid or expired 6-digit TOTP code")

    cfg.is_enabled = True
    cfg.verified_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(cfg)

    return {"mfa_enabled": True, "verified_at": cfg.verified_at}


@router.post("/mfa/disable", response_model=MFAStatusResponse)
def disable_mfa_totp(
    req: MFAVerifyRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cfg = db.query(UserMFAConfig).filter(UserMFAConfig.user_id == current_user.id).first()
    if not cfg or not cfg.is_enabled:
        return {"mfa_enabled": False, "verified_at": None}

    if not verify_totp_code(cfg.totp_secret, req.code):
        raise HTTPException(status_code=400, detail="Invalid 6-digit TOTP code")

    cfg.is_enabled = False
    db.commit()
    return {"mfa_enabled": False, "verified_at": cfg.verified_at}
