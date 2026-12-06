import base64
import hashlib
import hmac
import secrets
import struct
import time
from typing import Optional
from urllib.parse import quote


def generate_totp_secret(num_bytes: int = 20) -> str:
    """Generates a cryptographically random Base32 TOTP secret (RFC 6238)."""
    raw = secrets.token_bytes(num_bytes)
    return base64.b32encode(raw).decode("ascii").rstrip("=")


def _decode_base32(secret: str) -> bytes:
    cleaned = secret.strip().replace(" ", "").upper()
    padding = (-len(cleaned)) % 8
    return base64.b32decode(cleaned + ("=" * padding), casefold=True)


def generate_totp_code(
    secret: str,
    timestamp: Optional[int] = None,
    interval: int = 30,
    digits: int = 6,
) -> str:
    """Computes a 6-digit HMAC-SHA1 TOTP code per RFC 6238 / RFC 4226."""
    ts = int(time.time()) if timestamp is None else int(timestamp)
    counter = ts // interval
    key = _decode_base32(secret)
    msg = struct.pack(">Q", counter)
    digest = hmac.new(key, msg, hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    binary = struct.unpack(">I", digest[offset : offset + 4])[0] & 0x7FFFFFFF
    otp = binary % (10**digits)
    return str(otp).zfill(digits)


def verify_totp_code(
    secret: str,
    code: str,
    window: int = 1,
    timestamp: Optional[int] = None,
    interval: int = 30,
    digits: int = 6,
) -> bool:
    """Verifies a TOTP code within +/- `window` time steps using constant-time comparison."""
    normalized = (code or "").strip()
    if len(normalized) != digits or not normalized.isdigit():
        return False

    ts = int(time.time()) if timestamp is None else int(timestamp)
    for step_offset in range(-window, window + 1):
        candidate = generate_totp_code(
            secret=secret,
            timestamp=ts + (step_offset * interval),
            interval=interval,
            digits=digits,
        )
        if hmac.compare_digest(candidate, normalized):
            return True
    return False


def build_otpauth_uri(secret: str, email: str, issuer: str = "ExamSentinel AI") -> str:
    """Builds a standard otpauth:// URI compatible with Google Authenticator / Authy."""
    label = quote(f"{issuer}:{email}")
    issuer_param = quote(issuer)
    return f"otpauth://totp/{label}?secret={secret}&issuer={issuer_param}&algorithm=SHA1&digits=6&period=30"
