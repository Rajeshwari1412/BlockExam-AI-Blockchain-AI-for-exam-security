import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.core.database import Base, engine, SessionLocal
from app.core.rate_limiter import login_rate_limiter
from app.services.simulator_service import SimulatorService


@pytest.fixture(scope="module")
def client():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    SimulatorService.seed_synthetic_dataset(db)
    db.close()
    login_rate_limiter.reset_all()
    yield TestClient(app)
    login_rate_limiter.reset_all()


def test_refresh_token_rotation_reuse_detection_and_logout(client):
    login_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "analyst@examsentinel.edu", "password": "Sentinel@2026"},
    )
    assert login_resp.status_code == 200
    data = login_resp.json()
    assert data["refresh_token"]
    rt1 = data["refresh_token"]
    access = data["access_token"]

    # Rotate rt1 -> rt2
    rot = client.post("/api/v1/auth/refresh", json={"refresh_token": rt1})
    assert rot.status_code == 200
    rt2 = rot.json()["refresh_token"]
    assert rt2 and rt2 != rt1

    # Reusing revoked rt1 must fail with 401 AND revoke rt2 as a safety measure
    reuse = client.post("/api/v1/auth/refresh", json={"refresh_token": rt1})
    assert reuse.status_code == 401

    assert client.post("/api/v1/auth/refresh", json={"refresh_token": rt2}).status_code == 401

    # Fresh login -> explicit logout revokes refresh token
    login2 = client.post(
        "/api/v1/auth/login",
        json={"email": "analyst@examsentinel.edu", "password": "Sentinel@2026"},
    )
    rt3 = login2.json()["refresh_token"]
    headers = {"Authorization": f"Bearer {login2.json()['access_token']}"}
    out = client.post("/api/v1/auth/logout", headers=headers, json={"refresh_token": rt3})
    assert out.status_code == 200
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": rt3}).status_code == 401


def test_login_history_and_rate_limiting(client):
    login_rate_limiter.reset_all()
    bad_email = "ratelimit.test@examsentinel.edu"
    for _ in range(8):
        r = client.post("/api/v1/auth/login", json={"email": bad_email, "password": "wrong"})
        assert r.status_code == 401

    blocked = client.post("/api/v1/auth/login", json={"email": bad_email, "password": "wrong"})
    assert blocked.status_code == 429
    login_rate_limiter.reset_all()

    # Candidate sees own login history; Analyst sees all including failures
    ca = client.post("/api/v1/auth/login", json={"email": "candidate.01@examsentinel.edu", "password": "Sentinel@2026"})
    ca_hdr = {"Authorization": f"Bearer {ca.json()['access_token']}"}
    ca_hist = client.get("/api/v1/auth/login-history", headers=ca_hdr)
    assert ca_hist.status_code == 200
    assert all(row["email"] == "candidate.01@examsentinel.edu" for row in ca_hist.json())

    an = client.post("/api/v1/auth/login", json={"email": "analyst@examsentinel.edu", "password": "Sentinel@2026"})
    an_hdr = {"Authorization": f"Bearer {an.json()['access_token']}"}
    an_hist = client.get("/api/v1/auth/login-history", headers=an_hdr)
    assert an_hist.status_code == 200
    assert any(row["failure_reason"] == "RATE_LIMITED" for row in an_hist.json())


def test_persisted_exam_sessions_and_proctor_actions(client):
    invig = client.post(
        "/api/v1/auth/login",
        json={"email": "invigilator.alpha@examsentinel.edu", "password": "Sentinel@2026"},
    )
    hdr = {"Authorization": f"Bearer {invig.json()['access_token']}"}

    sessions = client.get("/api/v1/exams/sessions/live", headers=hdr)
    assert sessions.status_code == 200
    assert len(sessions.json()) >= 1
    sid = sessions.json()[0]["session_id"]

    warn = client.post(f"/api/v1/exams/sessions/{sid}/proctor-action?action=WARN", headers=hdr)
    assert warn.status_code == 200
    assert warn.json()["status"] == "FLAGGED"

    after_warn = client.get("/api/v1/exams/sessions/live", headers=hdr).json()
    matched = next(s for s in after_warn if s["session_id"] == sid)
    assert matched["status"] == "FLAGGED_ANOMALY"

    clear = client.post(f"/api/v1/exams/sessions/{sid}/proctor-action?action=CLEAR", headers=hdr)
    assert clear.status_code == 200
    assert clear.json()["status"] == "ACTIVE"
