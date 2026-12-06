import hashlib
import uuid
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.core.database import Base, engine, SessionLocal
from app.core.totp import (
    generate_totp_secret,
    generate_totp_code,
    verify_totp_code,
    build_otpauth_uri,
)
from app.blockchain.merkle_tree import (
    build_merkle_tree,
    generate_merkle_proof,
    verify_merkle_proof,
)
from app.services.blockchain_service import BlockchainService
from app.services.simulator_service import SimulatorService
from app.agents.investigation_agent import InvestigationAgent
from app.models import User, UserMFAConfig, SecurityIncident


@pytest.fixture(scope="module")
def db_session():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    SimulatorService.seed_synthetic_dataset(db)
    yield db
    db.close()


def test_merkle_tree_build_proof_and_tamper_rejection():
    leaves = [
        hashlib.sha256(f"event-{i}".encode("utf-8")).hexdigest()
        for i in range(5)  # odd leaf count tests duplication padding
    ]
    tree = build_merkle_tree(leaves)
    root = tree["root"]
    assert len(root) == 64

    for idx, leaf in enumerate(leaves):
        proof = generate_merkle_proof(leaves, idx)
        assert verify_merkle_proof(leaf, proof, root) is True

        # Tampered leaf must fail verification
        tampered_leaf = hashlib.sha256(f"tampered-{idx}".encode("utf-8")).hexdigest()
        assert verify_merkle_proof(tampered_leaf, proof, root) is False


def test_merkle_batch_anchoring_and_proof_service(db_session):
    ev_uuid = f"EVT-MKL-{uuid.uuid4().hex[:8].upper()}"
    ev_hash = hashlib.sha256(ev_uuid.encode("utf-8")).hexdigest()
    BlockchainService.anchor_generic_event(
        db=db_session,
        event_uuid=ev_uuid,
        event_type="QP_SEAL_TEST",
        user_id="USR-TEST",
        record_hash=ev_hash,
    )

    batch = BlockchainService.anchor_merkle_batch(db_session, limit=25)
    assert batch["batch_code"].startswith("MKL-")
    assert len(batch["merkle_root"]) == 64
    assert ev_uuid in batch["event_uuids"]

    proof_res = BlockchainService.get_merkle_proof_for_event(db_session, ev_uuid)
    assert proof_res["is_verified"] is True
    assert proof_res["merkle_root"] == batch["merkle_root"]
    assert proof_res["leaf_hash"] == ev_hash


def test_totp_rfc6238_generation_and_verification():
    secret = generate_totp_secret()
    assert len(secret) >= 16

    ts = 1700000000
    code = generate_totp_code(secret, timestamp=ts)
    assert len(code) == 6 and code.isdigit()

    assert verify_totp_code(secret, code, window=1, timestamp=ts) is True
    assert verify_totp_code(secret, code, window=1, timestamp=ts + 29) is True
    assert verify_totp_code(secret, "000000" if code != "000000" else "111111", timestamp=ts) is False

    uri = build_otpauth_uri(secret, "analyst@examsentinel.edu")
    assert uri.startswith("otpauth://totp/")
    assert f"secret={secret}" in uri


def test_mfa_auth_lifecycle_via_api(db_session):
    client = TestClient(app)

    # 1. Login as candidate (MFA initially disabled)
    login_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "candidate.01@examsentinel.edu", "password": "Sentinel@2026"},
    )
    assert login_resp.status_code == 200
    token = login_resp.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Setup TOTP
    setup_resp = client.post("/api/v1/auth/mfa/setup", headers=headers)
    assert setup_resp.status_code == 200
    secret = setup_resp.json()["secret"]
    assert setup_resp.json()["mfa_enabled"] is False

    # 3. Verify TOTP and enable MFA
    valid_code = generate_totp_code(secret)
    verify_resp = client.post(
        "/api/v1/auth/mfa/verify",
        headers=headers,
        json={"code": valid_code},
    )
    assert verify_resp.status_code == 200
    assert verify_resp.json()["mfa_enabled"] is True

    # 4. Login without TOTP must now fail with 401 MFA_REQUIRED
    blocked_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "candidate.01@examsentinel.edu", "password": "Sentinel@2026"},
    )
    assert blocked_resp.status_code == 401
    assert "MFA_REQUIRED" in blocked_resp.json()["detail"]

    # 5. Login with valid TOTP succeeds
    mfa_login_resp = client.post(
        "/api/v1/auth/login",
        json={
            "email": "candidate.01@examsentinel.edu",
            "password": "Sentinel@2026",
            "totp_code": generate_totp_code(secret),
        },
    )
    assert mfa_login_resp.status_code == 200

    # 6. Cleanup: disable MFA so demo account stays usable
    disable_resp = client.post(
        "/api/v1/auth/mfa/disable",
        headers=headers,
        json={"code": generate_totp_code(secret)},
    )
    assert disable_resp.status_code == 200
    assert disable_resp.json()["mfa_enabled"] is False


@pytest.mark.asyncio
async def test_investigation_agent_and_ai_incident_endpoint(db_session):
    agent = InvestigationAgent()
    result = await agent.process({
        "event": {
            "event_uuid": "EVT-AI-1",
            "event_type": "BULK_DOWNLOAD",
            "user_id": "USR-1",
            "ip_address": "198.51.100.5",
            "location": "External",
            "timestamp": "2026-10-02T02:15:00Z",
        },
        "recent_events": [{"event_type": "LOGIN"}, {"event_type": "BULK_DOWNLOAD"}],
        "risk_data": {
            "overall_risk_score": 88.0,
            "risk_tier": "CRITICAL",
            "threat_category": "Data Exfiltration",
            "risk_factors": ["Bulk Download"],
        },
        "anomaly_data": {"feature_contributions": {"download_volume_ratio": 64.0}},
        "monitoring_flags": ["AFTER_HOURS_ACCESS"],
    })
    assert result["agent_status"] == "ALERT"
    assert "analysis_engine" in result
    assert len(result["root_cause_hypothesis"]) > 20

    # Test API endpoint on an existing or temporary incident
    client = TestClient(app)
    login_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "analyst@examsentinel.edu", "password": "Sentinel@2026"},
    )
    assert login_resp.status_code == 200
    token = login_resp.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    inc = db_session.query(SecurityIncident).first()
    if inc is None:
        analyst = db_session.query(User).filter(User.email == "analyst@examsentinel.edu").first()
        inc = SecurityIncident(
            incident_code=f"INC-TEST-{uuid.uuid4().hex[:6].upper()}",
            title="Test AI Analysis Incident",
            severity="HIGH",
            status="OPEN",
            user_id=analyst.id,
            risk_score=78.0,
            threat_category="Privilege Escalation",
        )
        db_session.add(inc)
        db_session.commit()
        db_session.refresh(inc)

    ai_resp = client.post(f"/api/v1/incidents/{inc.id}/ai-analyze", headers=headers)
    assert ai_resp.status_code == 200
    body = ai_resp.json()
    assert body["success"] is True
    assert "analysis_engine" in body
    assert len(body["suggested_action"]) > 10
