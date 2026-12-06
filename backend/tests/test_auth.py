import pytest
from app.core.security import get_password_hash, verify_password, create_access_token, decode_access_token

def test_password_hashing():
    pwd = "SentinelSecure2026!"
    hashed = get_password_hash(pwd)
    assert hashed != pwd
    assert verify_password(pwd, hashed) is True
    assert verify_password("WrongPassword", hashed) is False

def test_jwt_token_generation():
    user_id = "USR-TEST-001"
    role = "Security Analyst"
    token = create_access_token(subject=user_id, role=role)
    assert isinstance(token, str)
    
    payload = decode_access_token(token)
    assert payload is not None
    assert payload.get("sub") == user_id
    assert payload.get("role") == role


def test_register_and_login_flow():
    import uuid
    from fastapi.testclient import TestClient
    from app.main import app
    from app.core.database import Base, engine

    Base.metadata.create_all(bind=engine)
    client = TestClient(app)
    unique_email = f"reg.user.{uuid.uuid4().hex[:8]}@examsentinel.edu"

    reg_resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": unique_email,
            "full_name": "Test Registered User",
            "role": "Candidate",
            "department": "Computer Science",
            "password": "TestPassword123!",
        },
    )
    assert reg_resp.status_code == 200
    assert reg_resp.json()["email"] == unique_email
    assert reg_resp.json()["role"] == "Candidate"

    login_resp = client.post(
        "/api/v1/auth/login",
        json={"email": unique_email, "password": "TestPassword123!"},
    )
    assert login_resp.status_code == 200
    assert "access_token" in login_resp.json()
