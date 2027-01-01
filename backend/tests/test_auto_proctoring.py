import pytest
from fastapi.testclient import TestClient

from app.core.database import Base, SessionLocal, engine
from app.main import app
from app.services.simulator_service import SimulatorService


@pytest.fixture(scope="module")
def client():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    SimulatorService.seed_synthetic_dataset(db)
    db.close()
    yield TestClient(app)


def _login(client, email):
    r = client.post("/api/v1/auth/login", json={"email": email, "password": "Sentinel@2026"})
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_multi_signal_autonomous_proctoring_lifecycle(client):
    cand_hdr = _login(client, "candidate.01@examsentinel.edu")
    ea_hdr = _login(client, "examadmin@examsentinel.edu")

    exams = client.get("/api/v1/exams/", headers=cand_hdr).json()
    exam_id = exams[0]["id"]

    # Initialize session (starting device = LAPTOP-A, IP = 10.0.0.10)
    r0 = client.post(
        f"/api/v1/exams/{exam_id}/proctor-event",
        headers={**cand_hdr, "X-Forwarded-For": "10.0.0.10"},
        json={"signal": "TAB_SWITCH", "detail": "First tab switch", "device_fingerprint": "LAPTOP-A"},
    )
    assert r0.status_code == 200
    d0 = r0.json()
    assert d0["session_status"] == "ACTIVE"
    assert d0["auto_action"] == "NONE"
    assert d0["risk_score"] == 15
    session_id = d0["session_id"]

    # Second signal: COPY_PASTE_ATTEMPT (+20 -> 35, still ACTIVE)
    r1 = client.post(
        f"/api/v1/exams/{exam_id}/proctor-event",
        headers={**cand_hdr, "X-Forwarded-For": "10.0.0.10"},
        json={"signal": "COPY_PASTE_ATTEMPT", "detail": "Blocked copy", "device_fingerprint": "LAPTOP-A"},
    )
    assert r1.status_code == 200
    assert r1.json()["session_status"] == "ACTIVE"
    assert r1.json()["risk_score"] == 35

    # Third signal: FULLSCREEN_EXIT (+20 -> 55 >= 40 -> AUTO_PROCTOR_WARN)
    r2 = client.post(
        f"/api/v1/exams/{exam_id}/proctor-event",
        headers={**cand_hdr, "X-Forwarded-For": "10.0.0.10"},
        json={"signal": "FULLSCREEN_EXIT", "detail": "Left fullscreen", "device_fingerprint": "LAPTOP-A"},
    )
    assert r2.status_code == 200
    d2 = r2.json()
    assert d2["session_status"] == "FLAGGED"
    assert d2["auto_action"] == "WARN"
    assert d2["risk_score"] == 55
    assert d2["decision_source"] == "AUTO_AGENT"

    # Server-side DEVICE_CHANGE (+40) + DEVTOOLS_SHORTCUT (+25) -> >= 85 -> AUTO_PROCTOR_TERMINATE
    r3 = client.post(
        f"/api/v1/exams/{exam_id}/proctor-event",
        headers={**cand_hdr, "X-Forwarded-For": "10.0.0.10"},
        json={"signal": "DEVTOOLS_SHORTCUT", "detail": "Pressed F12", "device_fingerprint": "LAPTOP-B"},
    )
    assert r3.status_code == 200
    d3 = r3.json()
    assert d3["session_status"] == "TERMINATED"
    assert d3["auto_action"] == "TERMINATE"
    assert d3["locked"] is True
    assert "DEVICE_CHANGE" in d3["triggered_signals"]

    # Terminated session blocks exam submission with 403
    sub_resp = client.post(
        f"/api/v1/exams/{exam_id}/submit",
        headers=cand_hdr,
        json={"exam_id": exam_id, "answers": {}, "tab_switches": 1},
    )
    assert sub_resp.status_code == 403

    # Exam Admin sees real violations, decision_source, and honest webcam status
    live = client.get("/api/v1/exams/sessions/live", headers=ea_hdr).json()
    matched = next(s for s in live if s["session_id"] == session_id)
    assert matched["status"] == "TERMINATED"
    assert matched["decision_source"] == "AUTO_AGENT"
    assert matched["webcam_status"] == "NOT_CONNECTED"
    assert matched["violations"]["FULLSCREEN_EXIT"] == 1
    assert matched["violations"]["DEVICE_CHANGE"] == 1

    # Exam Admin clears flag -> session resets to ACTIVE and risk window resets to 0
    clr = client.post(f"/api/v1/exams/sessions/{session_id}/proctor-action?action=CLEAR", headers=ea_hdr)
    assert clr.status_code == 200
    st = client.get(f"/api/v1/exams/{exam_id}/session-status", headers=cand_hdr).json()
    assert st["session_status"] == "ACTIVE"
    assert st["locked"] is False
    assert st["risk_score"] == 0
