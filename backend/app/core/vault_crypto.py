"""Encrypted question paper file storage using Fernet (AES-128-CBC + HMAC-SHA256)."""
import base64
import hashlib
import re
import uuid
from pathlib import Path
from typing import Tuple

from cryptography.fernet import Fernet, InvalidToken
from fastapi import HTTPException

from app.core.config import settings

UPLOAD_DIR = Path(__file__).resolve().parents[2] / "uploads" / "papers"
ALLOWED_EXTENSIONS = {".pdf", ".docx", ".txt"}
MAX_FILE_BYTES = 10 * 1024 * 1024  # 10 MB


def _get_fernet() -> Fernet:
    digest = hashlib.sha256(settings.SECRET_KEY.encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def sanitize_filename(filename: str) -> str:
    base = Path(filename or "paper.txt").name
    safe = re.sub(r"[^A-Za-z0-9._-]", "_", base).strip("._") or "paper.txt"
    return safe[:120]


def validate_and_encrypt_save(raw_bytes: bytes, original_filename: str) -> Tuple[str, str, str]:
    """
    Validates extension and size, encrypts bytes at rest with Fernet, and returns:
    (file_uri, sha256_hex, safe_original_filename)
    """
    safe_name = sanitize_filename(original_filename)
    ext = Path(safe_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{ext}'. Allowed: .pdf, .docx, .txt",
        )
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(raw_bytes) > MAX_FILE_BYTES:
        raise HTTPException(status_code=400, detail="File exceeds 10 MB maximum size.")

    sha256_hex = hashlib.sha256(raw_bytes).hexdigest()
    token = _get_fernet().encrypt(raw_bytes)

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    stored_name = f"{uuid.uuid4().hex}{ext}.enc"
    target = (UPLOAD_DIR / stored_name).resolve()
    if not target.is_relative_to(UPLOAD_DIR.resolve()):
        raise HTTPException(status_code=400, detail="Invalid storage path.")
    target.write_bytes(token)

    file_uri = f"localenc://{stored_name}|{safe_name}"
    return file_uri, sha256_hex, safe_name


def parse_file_uri(file_uri: str) -> Tuple[str, str]:
    """Returns (stored_name, original_filename) for localenc:// URIs, else ('', '')."""
    if not file_uri or not file_uri.startswith("localenc://"):
        return "", ""
    rest = file_uri[len("localenc://"):]
    if "|" in rest:
        stored_name, orig_name = rest.split("|", 1)
    else:
        stored_name, orig_name = rest, "question_paper.pdf"
    return stored_name, sanitize_filename(orig_name)


def load_and_decrypt(file_uri: str) -> Tuple[bytes, str]:
    stored_name, orig_name = parse_file_uri(file_uri)
    if not stored_name:
        raise HTTPException(status_code=404, detail="No encrypted file is attached to this paper.")
    target = (UPLOAD_DIR / stored_name).resolve()
    if not target.is_relative_to(UPLOAD_DIR.resolve()) or not target.exists():
        raise HTTPException(status_code=404, detail="Stored encrypted file not found.")
    try:
        plaintext = _get_fernet().decrypt(target.read_bytes())
    except InvalidToken:
        raise HTTPException(status_code=500, detail="Failed to decrypt question paper file (key mismatch or tampered bytes).")
    return plaintext, orig_name


def delete_encrypted_file(file_uri: str) -> None:
    stored_name, _ = parse_file_uri(file_uri)
    if not stored_name:
        return
    target = (UPLOAD_DIR / stored_name).resolve()
    if target.is_relative_to(UPLOAD_DIR.resolve()) and target.exists():
        target.unlink(missing_ok=True)
