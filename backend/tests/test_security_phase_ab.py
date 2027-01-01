import uuid
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.core.database import Base, engine, SessionLocal
from app.core.totp import generate_totp_code
from app.services.simulator_service import SimulatorService
from app.agents.behavioral_analysis_agent import BehavioralAnalysisAgent


@pytest.fixture(scope="module")
def env():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    SimulatorService.seed_synthetic_dataset(db)
    db.close()

    client = TestClient(app)

    def login(email: str):
        r = client.post("/api/v1/auth/login", json={"email": email, "password": "Sentinel@2026"})
        assert r.status_code == 200
        data = r.json()
        return {"Authorization": f"Bearer {data['access_token']}"}, data["user"]

    sa_hdr, sa_user = login("superadmin@examsentinel.edu")
    an_hdr, _ = login("analyst@examsentinel.edu")
    ca_hdr, ca_user = login("candidate.01@examsentinel.edu")

    yield client, {
        "super_admin": sa_hdr,
        "super_admin_user": sa_user,
        "analyst": an_hdr,
        "candidate": ca_hdr,
        "candidate_user": ca_user,
    }


def test_unauthenticated_requests_rejected_across_routers(env):
    client, _ = env
    protected_gets = [
        "/api/v1/auth/users",
        "/api/v1/activities/",
        "/api/v1/incidents/",
        "/api/v1/incidents/alerts",
        "/api/v1/blockchain/records",
        "/api/v1/blockchain/merkle/batches",
        "/api/v1/dashboard/metrics",
        "/api/v1/agents/status",
        "/api/v1/agents/runs",
        "/api/v1/ml/status",
        "/api/v1/ml/evaluation",
        "/api/v1/simulation/scenarios",
    ]
    for path in protected_gets:
        assert client.get(path).status_code == 401, f"Expected 401 on {path}"

    assert client.post("/api/v1/ml/retrain").status_code == 401
    assert client.post("/api/v1/simulation/seed").status_code == 401
    assert client.post("/api/v1/blockchain/merkle/anchor-batch").status_code == 401


def test_privilege_escalation_and_event_forgery_blocked(env):
    client, ctx = env
    ca = ctx["candidate"]
    sa_user = ctx["super_admin_user"]

    # Public caller cannot register as Super Admin
    r_esc = client.post(
        "/api/v1/auth/register",
        json={
            "email": f"fake.sa.{uuid.uuid4().hex[:6]}@evil.edu",
            "full_name": "Fake Admin",
            "role": "Super Admin",
            "department": "None",
            "password": "StrongPassword123!",
        },
    )
    assert r_esc.status_code == 403

    # Candidate blocked from ops endpoints
    assert client.get("/api/v1/auth/users", headers=ca).status_code == 403
    assert client.get("/api/v1/incidents/", headers=ca).status_code == 403
    assert client.get("/api/v1/activities/", headers=ca).status_code == 403
    assert client.post("/api/v1/ml/retrain", headers=ca).status_code == 403
    assert client.post("/api/v1/simulation/step/1", headers=ca).status_code == 403
    assert client.post("/api/v1/blockchain/merkle/anchor-batch", headers=ca).status_code == 403

    # Candidate cannot fabricate activity events for Super Admin
    forged = client.post(
        "/api/v1/activities/ingest",
        headers=ca,
        json={"user_id": sa_user["id"], "event_type": "LOGIN"},
    )
    assert forged.status_code == 403

    # Candidate cannot submit privileged event types for themselves
    priv = client.post(
        "/api/v1/activities/ingest",
        headers=ca,
        json={"user_id": ctx["candidate_user"]["id"], "event_type": "PRIVILEGE_ESCALATION"},
    )
    assert priv.status_code == 403


def test_super_admin_self_suspension_blocked_and_status_toggle(env):
    client, ctx = env
    sa = ctx["super_admin"]
    sa_id = ctx["super_admin_user"]["id"]

    self_block = client.patch(
        f"/api/v1/auth/users/{sa_id}/status",
        headers=sa,
        json={"is_suspended": True},
    )
    assert self_block.status_code == 400

    # Candidate cannot suspend anyone
    assert client.patch(
        f"/api/v1/auth/users/{sa_id}/status",
        headers=ctx["candidate"],
        json={"is_suspended": True},
    ).status_code == 403


def test_oauth_token_endpoint_handles_mfa_without_name_error(env):
    client, ctx = env
    headers = ctx["candidate"]

    setup = client.post("/api/v1/auth/mfa/setup", headers=headers)
    secret = setup.json()["secret"]
    client.post("/api/v1/auth/mfa/verify", headers=headers, json={"code": generate_totp_code(secret)})

    try:
        # Missing X-TOTP-Code -> 401 MFA_REQUIRED (not 500 NameError!)
        blocked = client.post(
            "/api/v1/auth/token",
            data={"username": "candidate.01@examsentinel.edu", "password": "Sentinel@2026"},
        )
        assert blocked.status_code == 401
        assert "MFA_REQUIRED" in blocked.json()["detail"]

        ok = client.post(
            "/api/v1/auth/token",
            data={"username": "candidate.01@examsentinel.edu", "password": "Sentinel@2026"},
            headers={"X-TOTP-Code": generate_totp_code(secret)},
        )
        assert ok.status_code == 200
        assert "access_token" in ok.json()
    finally:
        client.post("/api/v1/auth/mfa/disable", headers=headers, json={"code": generate_totp_code(secret)})


def test_ml_independent_evaluation_and_dashboard_metrics(env):
    client, ctx = env
    an = ctx["analyst"]

    ev = client.get("/api/v1/ml/evaluation", headers=an)
    assert ev.status_code == 200
    body = ev.json()
    assert body["dataset_type"] == "independent_synthetic_labelled"
    assert body["total_samples"] == 500
    for key in ("precision", "recall", "f1_score", "roc_auc"):
        assert 0.0 <= body[key] <= 1.0
    cm = body["confusion_matrix"]
    assert cm["tn"] + cm["fp"] + cm["fn"] + cm["tp"] == 500

    pred = client.post(
        "/api/v1/ml/predict",
        headers=an,
        json={"hour_of_day": 13, "is_after_hours": 0, "download_volume_ratio": 1.0},
    )
    assert pred.status_code == 200
    assert "model_version" in pred.json()
    assert "execution_duration_ms" in pred.json()

    dash = client.get("/api/v1/dashboard/metrics", headers=an)
    assert dash.status_code == 200
    assert dash.json()["summary"]["blockchain_status"] in ("CONNECTED_RPC", "MOCK_LEDGER_FALLBACK")
    assert len(dash.json()["radar_data"]) == 6


@pytest.mark.asyncio
async def test_behavioral_agent_cold_start_dampening():
    agent = BehavioralAnalysisAgent()
    res = await agent.process({
        "features": {"is_after_hours": 0, "ip_novelty": 1, "device_novelty": 0, "download_volume_ratio": 1.0},
        "user_profile": None,
        "recent_events": [],
        "event": {"ip_address": "198.51.100.9"},
    })
    assert res["cold_start"] is True
    assert res["behavioral_variance_score"] <= 30.0
    assert res["agent_status"] != "ALERT"
