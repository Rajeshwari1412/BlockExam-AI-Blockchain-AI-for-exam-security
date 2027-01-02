import uuid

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


def test_exam_admin_full_lifecycle(client):
    ea_hdr = _login(client, "examadmin@examsentinel.edu")
    qp_hdr = _login(client, "qp.manager@examsentinel.edu")
    cand_hdr = _login(client, "candidate.01@examsentinel.edu")
    invig_hdr = _login(client, "invigilator.alpha@examsentinel.edu")

    # 1. Schedule metadata-only exam -> paper_status == NO_PAPER
    code = f"EA-FULL-{uuid.uuid4().hex[:6].upper()}"
    created = client.post(
        "/api/v1/exams/",
        headers=ea_hdr,
        json={
            "exam_code": code,
            "title": "Exam Admin Full Lifecycle",
            "subject": "Security",
            "start_time": "2027-02-01T09:00:00Z",
            "end_time": "2027-02-01T11:00:00Z",
            "duration_minutes": 120,
            "total_marks": 100,
            "passing_marks": 40,
            "status": "SCHEDULED",
        },
    )
    assert created.status_code == 200
    exam_id = created.json()["id"]
    assert created.json()["paper_status"] == "NO_PAPER"

    # 2. Assign candidate -> check roster has enrollment_no & seat_number
    users = client.get("/api/v1/auth/users", headers=ea_hdr).json()
    cand_user = next(u for u in users if u["email"] == "candidate.01@examsentinel.edu")
    invig_user = next(u for u in users if u["email"] == "invigilator.alpha@examsentinel.edu")

    assign_c = client.post(f"/api/v1/exams/{exam_id}/assign-candidates", headers=ea_hdr, json={"user_ids": [cand_user["id"]]})
    assert assign_c.status_code == 200
    roster = client.get(f"/api/v1/exams/{exam_id}/candidates", headers=ea_hdr).json()
    assert len(roster) == 1
    assert roster[0]["enrollment_no"]
    assert roster[0]["seat_number"]

    # 3. Assign invigilator -> check invigilator_count == 1 -> unassign -> 0
    ai = client.post(
        f"/api/v1/exams/{exam_id}/assign-invigilators",
        headers=ea_hdr,
        json={"user_ids": [invig_user["id"]], "room_label": "Hall B"},
    )
    assert ai.status_code == 200
    inv_list = client.get(f"/api/v1/exams/{exam_id}/invigilators", headers=ea_hdr).json()
    assert len(inv_list) == 1 and inv_list[0]["room_label"] == "Hall B"

    # Invigilator scoping: sees session created on their assigned exam
    client.get(f"/api/v1/exams/{exam_id}/session-status", headers=cand_hdr)
    # Candidate submits appeal -> shows up on live proctoring card as latest_appeal
    ap = client.post(
        f"/api/v1/exams/{exam_id}/proctor-appeal",
        headers=cand_hdr,
        json={"reason": "Laptop lost power briefly"},
    )
    assert ap.status_code == 200
    live = client.get("/api/v1/exams/sessions/live", headers=invig_hdr).json()
    assert any(s["exam_code"] == code and s["latest_appeal"] and "power" in s["latest_appeal"]["reason"].lower() for s in live)

    unassign_i = client.delete(f"/api/v1/exams/{exam_id}/invigilators/{invig_user['id']}", headers=ea_hdr)
    assert unassign_i.status_code == 200

    # 4. QP Manager creates draft paper -> paper_status becomes DRAFT -> seals -> ENCRYPTED
    p = client.post(
        "/api/v1/exams/papers",
        headers=qp_hdr,
        json={"exam_id": exam_id, "paper_code": f"QP-{code}", "watermark_tag": "WM-TEST", "max_allowed_downloads": 2},
    )
    assert p.status_code == 200
    paper_id = p.json()["id"]
    exams_after_draft = client.get("/api/v1/exams/", headers=ea_hdr).json()
    assert next(e for e in exams_after_draft if e["id"] == exam_id)["paper_status"] == "DRAFT"

    # Sealed exam CANNOT be deleted
    assert client.post(f"/api/v1/exams/{exam_id}/seal", headers=qp_hdr).status_code in (404, 405)
    assert client.post(f"/api/v1/exams/papers/{paper_id}/seal", headers=qp_hdr).status_code == 200
    exams_after_seal = client.get("/api/v1/exams/", headers=ea_hdr).json()
    assert next(e for e in exams_after_seal if e["id"] == exam_id)["paper_status"] == "ENCRYPTED"
    assert client.delete(f"/api/v1/exams/{exam_id}", headers=ea_hdr).status_code == 400

    # 5. Delete empty unsealed exam succeeds (and Candidate is blocked with 403)
    code2 = f"EA-DEL-{uuid.uuid4().hex[:6].upper()}"
    e2 = client.post(
        "/api/v1/exams/",
        headers=ea_hdr,
        json={
            "exam_code": code2,
            "title": "Delete Me Exam",
            "subject": "Misc",
            "start_time": "2027-02-02T09:00:00Z",
            "end_time": "2027-02-02T10:00:00Z",
            "duration_minutes": 60,
            "total_marks": 50,
            "passing_marks": 20,
            "status": "SCHEDULED",
        },
    ).json()["id"]
    assert client.delete(f"/api/v1/exams/{e2}", headers=cand_hdr).status_code == 403
    del_resp = client.delete(f"/api/v1/exams/{e2}", headers=ea_hdr)
    assert del_resp.status_code == 200
    assert del_resp.json()["deleted_exam_code"] == code2
