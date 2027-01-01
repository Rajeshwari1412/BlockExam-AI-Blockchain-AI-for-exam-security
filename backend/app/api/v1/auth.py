from typing import List, Optional
from fastapi import APIRouter, Depends, Header, HTTPException, status
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from pydantic import BaseModel
from sqlalchemy.orm import Session
from datetime import datetime, timezone
import json

from app.core.database import get_db
from app.models import User, BehaviorProfile, UserMFAConfig
from app.schemas.user import (
    UserCreate,
    UserOut,
    Token,
    UserLogin,
    MFAStatusResponse,
    MFASetupResponse,
    MFAVerifyRequest,
)
from app.core.security import verify_password, get_password_hash, create_access_token, decode_access_token
from app.core.totp import generate_totp_secret, verify_totp_code, build_otpauth_uri

router = APIRouter(prefix="/auth", tags=["Authentication & RBAC"])

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/token")
optional_oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/token", auto_error=False)


class UserStatusUpdate(BaseModel):
    is_suspended: bool
    is_active: Optional[bool] = None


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


def _enforce_mfa_if_enabled(db: Session, user: User, totp_code: Optional[str]) -> None:
    mfa_cfg = db.query(UserMFAConfig).filter(UserMFAConfig.user_id == user.id).first()
    if mfa_cfg and mfa_cfg.is_enabled:
        if not totp_code or not verify_totp_code(mfa_cfg.totp_secret, totp_code):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="MFA_REQUIRED: Valid 6-digit TOTP authenticator code required",
            )


@router.post("/token", response_model=Token)
def login_for_access_token(
    form_data: OAuth2PasswordRequestForm = Depends(),
    x_totp_code: Optional[str] = Header(default=None, alias="X-TOTP-Code"),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.email == form_data.username).first()
    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if user.is_suspended:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is suspended")

    _enforce_mfa_if_enabled(db, user, x_totp_code)

    access_token = create_access_token(subject=user.id, role=user.role)
    return {"access_token": access_token, "token_type": "bearer", "user": user}


@router.post("/login", response_model=Token)
def login_json(body: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == body.email).first()
    if not user or not verify_password(body.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
        )
    if user.is_suspended:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is suspended")

    _enforce_mfa_if_enabled(db, user, body.totp_code)

    access_token = create_access_token(subject=user.id, role=user.role)
    return {"access_token": access_token, "token_type": "bearer", "user": user}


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
    if body.is_active is not None:
        user.is_active = body.is_active
    else:
        user.is_active = not body.is_suspended
    db.commit()
    db.refresh(user)
    return user


@router.post("/register", response_model=UserOut)
def register_user(
    user_in: UserCreate,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    """
    Public registration permits only the Candidate role.
    Provisioning privileged roles requires an authenticated Super Admin.
    """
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

    profile = BehaviorProfile(
        user_id=user.id,
        typical_login_start_hour=9,
        typical_login_end_hour=18,
        known_ips_json=json.dumps([]),
        known_devices_json=json.dumps([]),
    )
    db.add(profile)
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
