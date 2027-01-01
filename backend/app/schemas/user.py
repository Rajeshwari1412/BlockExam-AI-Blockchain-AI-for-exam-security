from typing import Optional, List
from datetime import datetime
from pydantic import BaseModel, ConfigDict, EmailStr

class UserBase(BaseModel):
    email: EmailStr
    full_name: str
    role: str
    department: Optional[str] = "Examination Division"

class UserCreate(UserBase):
    password: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str
    totp_code: Optional[str] = None

class UserOut(UserBase):
    id: str
    is_active: bool
    is_suspended: bool
    risk_tier: str
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)

class Token(BaseModel):
    access_token: str
    refresh_token: Optional[str] = None
    token_type: str = "bearer"
    user: UserOut


class RefreshTokenRequest(BaseModel):
    refresh_token: str


class LoginHistoryOut(BaseModel):
    id: str
    user_id: Optional[str] = None
    email: str
    ip_address: str
    user_agent: str
    success: bool
    failure_reason: Optional[str] = None
    timestamp: datetime

    model_config = ConfigDict(from_attributes=True)

class TokenPayload(BaseModel):
    sub: Optional[str] = None
    role: Optional[str] = None
    exp: Optional[int] = None


class MFAStatusResponse(BaseModel):
    mfa_enabled: bool
    verified_at: Optional[datetime] = None


class MFASetupResponse(BaseModel):
    secret: str
    otpauth_uri: str
    mfa_enabled: bool


class MFAVerifyRequest(BaseModel):
    code: str
