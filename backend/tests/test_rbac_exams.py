import uuid
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.core.database import Base, engine, SessionLocal
from app.models import Examination, QuestionPaper
from app.services.simulator_service import SimulatorService


@pytest.fixture(scope="module")
def client_and_tokens():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    SimulatorService.seed_synthetic_dataset(db)
    db.close()

    client = TestClient(app)

    def login(email: str) -> dict:
        r = client.post(
            "/api/v1/auth/login",
            json={"email": email, "password": "Sentinel@2026"},
        )
        assert r.status_code == 200, f"Login failed for {email}: {r.text}"
        return {"Authorization": f"Bearer {r.json()['access_token']}"}

    tokens = {
        "super_admin": login("superadmin@examsentinel.edu"),
        "analyst": login("analyst@examsentinel.edu"),
        "exam_admin": login("examadmin@examsentinel.edu"),
        "qp_manager": login("qp.manager@examsentinel.edu"),
        "invigilator": login("invigilator.alpha@examsentinel.edu"),
        "candidate": login("candidate.01@examsentinel.edu"),
    }
    yield client, tokens


def test_candidate_blocked_from_question_paper_and_admin_endpoints(client_and_tokens):
    client, tokens = client_and_tokens
    cand = tokens["candidate"]

    # Must NOT access question paper vault, creation, proctoring, or all submissions
    assert client.get("/api/v1/exams/papers/vault", headers=cand).status_code == 403
    assert client.get("/api/v1/exams/sessions/live", headers=cand).status_code == 403
    assert client.get("/api/v1/exams/submissions/all", headers=cand).status_code == 403
    assert client.post("/api/v1/exams/sessions/SESS-1/proctor-action?action=WARN", headers=cand).status_code == 403
    assert client.post(
        "/api/v1/exams/create-with-questions",
        headers=cand,
        json={
            "exam_code": f"HACK-{uuid.uuid4().hex[:6]}",
            "title": "Unauthorized Exam",
            "subject": "Security",
            "duration_minutes": 60,
            "total_marks": 100,
            "passing_marks": 40,
            "questions": [],
        },
    ).status_code == 403
    assert client.post("/api/v1/exams/submissions/SUB-FAKE/tamper-demo", headers=cand).status_code == 403

    # Unauthenticated must get 401
    assert client.get("/api/v1/exams/papers/vault").status_code == 401
    assert client.get("/api/v1/exams/").status_code == 401


def test_candidate_sees_only_assigned_exams_and_own_certificates(client_and_tokens):
    client, tokens = client_and_tokens
    cand = tokens["candidate"]

    exams_resp = client.get("/api/v1/exams/", headers=cand)
    assert exams_resp.status_code == 200
    codes = {e["exam_code"] for e in exams_resp.json()}
    assert "EXAM-2026-CS401" in codes
    assert "EXAM-2026-CY502" in codes
    assert "EXAM-2026-AI301" not in codes  # Unassigned exam must be hidden

    # Direct access to unassigned exam must return 403
    db = SessionLocal()
    try:
        unassigned = db.query(Examination).filter(Examination.exam_code == "EXAM-2026-AI301").first()
        assigned = db.query(Examination).filter(Examination.exam_code == "EXAM-2026-CS401").first()
    finally:
        db.close()

    assert client.get(f"/api/v1/exams/{unassigned.id}/questions-public", headers=cand).status_code == 403
    assert client.get(f"/api/v1/exams/{unassigned.id}", headers=cand).status_code == 403

    # Assigned exam detail must NOT expose question_papers to Candidate
    detail_resp = client.get(f"/api/v1/exams/{assigned.id}", headers=cand)
    assert detail_resp.status_code == 200
    assert "question_papers" not in detail_resp.json()

    # Own submissions accessible
    my_subs = client.get("/api/v1/exams/submissions/my", headers=cand)
    assert my_subs.status_code == 200


def test_question_paper_manager_permissions(client_and_tokens):
    client, tokens = client_and_tokens
    qp = tokens["qp_manager"]
    exam_admin = tokens["exam_admin"]
    invig = tokens["invigilator"]

    # QP Manager can list vault, create draft paper, seal it, and check access history
    vault = client.get("/api/v1/exams/papers/vault", headers=qp)
    assert vault.status_code == 200
    assert len(vault.json()) >= 1
    first_paper_id = vault.json()[0]["id"]
    first_exam_id = vault.json()[0]["exam_id"]

    new_paper_code = f"QP-RBAC-{uuid.uuid4().hex[:6].upper()}"
    created = client.post(
        "/api/v1/exams/papers",
        headers=qp,
        json={
            "exam_id": first_exam_id,
            "paper_code": new_paper_code,
            "watermark_tag": "RBAC-TEST-WM",
            "max_allowed_downloads": 3,
        },
    )
    assert created.status_code == 200
    new_paper_id = created.json()["id"]
    assert created.json()["status"] == "DRAFT"

    sealed = client.post(f"/api/v1/exams/papers/{new_paper_id}/seal", headers=qp)
    assert sealed.status_code == 200
    assert sealed.json()["status"] == "ENCRYPTED"
    assert len(sealed.json()["encryption_hash"]) == 64

    hist = client.get(f"/api/v1/exams/papers/{first_paper_id}/access-history", headers=qp)
    assert hist.status_code == 200

    # Exam Admin & Invigilator CANNOT seal papers, create raw draft papers, or view decrypted contents
    assert client.post(f"/api/v1/exams/papers/{new_paper_id}/seal", headers=exam_admin).status_code == 403
    assert client.get("/api/v1/exams/papers/vault", headers=invig).status_code == 403
    assert client.post(f"/api/v1/exams/papers/access/{first_paper_id}?action=DOWNLOAD", headers=exam_admin).status_code == 403
    assert client.post(f"/api/v1/exams/papers/access/{first_paper_id}?action=VIEW", headers=exam_admin).status_code == 403
    assert client.post(f"/api/v1/exams/papers/access/{first_paper_id}?action=VIEW", headers=tokens["analyst"]).status_code == 403
    # Exam Admin / Analyst do NOT receive confidential questions on GET /exams/{id}, only paper metadata
    ea_detail = client.get(f"/api/v1/exams/{first_exam_id}", headers=exam_admin)
    assert ea_detail.status_code == 200
    assert "questions" not in ea_detail.json()
    assert "question_papers" in ea_detail.json()

    # QP Manager CANNOT access live proctoring
    assert client.get("/api/v1/exams/sessions/live", headers=qp).status_code == 403


def test_invigilator_and_exam_admin_and_super_admin_permissions(client_and_tokens):
    client, tokens = client_and_tokens
    invig = tokens["invigilator"]
    exam_admin = tokens["exam_admin"]
    super_admin = tokens["super_admin"]
    analyst = tokens["analyst"]

    # Invigilator can monitor live sessions and view submissions, cannot create exams or access papers
    assert client.get("/api/v1/exams/sessions/live", headers=invig).status_code == 200
    assert client.get("/api/v1/exams/submissions/all", headers=invig).status_code == 200
    assert client.get("/api/v1/exams/papers/vault", headers=invig).status_code == 403

    # Exam Admin can read vault (no download), list sessions, view candidates
    assert client.get("/api/v1/exams/papers/vault", headers=exam_admin).status_code == 200
    assert client.get("/api/v1/exams/sessions/live", headers=exam_admin).status_code == 200

    # Strict separation of duties: Exam Admin CANNOT create exams with questions/auto-sealed papers
    assert client.post(
        "/api/v1/exams/create-with-questions",
        headers=exam_admin,
        json={
            "exam_code": f"EA-BLOCK-{uuid.uuid4().hex[:6]}",
            "title": "Blocked Bundled Exam",
            "subject": "Security",
            "duration_minutes": 60,
            "total_marks": 100,
            "passing_marks": 40,
            "questions": [],
        },
    ).status_code == 403

    # Exam Admin CAN schedule metadata-only exams (no questions, no paper) and update schedule
    sched_code = f"SCHED-{uuid.uuid4().hex[:6].upper()}"
    sched_resp = client.post(
        "/api/v1/exams/",
        headers=exam_admin,
        json={
            "exam_code": sched_code,
            "title": "Scheduled Only Exam",
            "subject": "Systems",
            "start_time": "2027-01-10T09:00:00Z",
            "end_time": "2027-01-10T11:00:00Z",
            "duration_minutes": 120,
            "total_marks": 100,
            "passing_marks": 40,
            "status": "SCHEDULED",
        },
    )
    assert sched_resp.status_code == 200
    sched_id = sched_resp.json()["id"]
    assert sched_resp.json()["question_count"] == 0

    upd = client.put(
        f"/api/v1/exams/{sched_id}/schedule",
        headers=exam_admin,
        json={"duration_minutes": 90, "passing_marks": 35, "status": "ONGOING"},
    )
    assert upd.status_code == 200
    assert upd.json()["duration_minutes"] == 90
    assert upd.json()["status"] == "ONGOING"

    # Analyst can audit vault (no download), sessions, submissions
    assert client.get("/api/v1/exams/papers/vault", headers=analyst).status_code == 200
    assert client.get("/api/v1/exams/sessions/live", headers=analyst).status_code == 200
    assert client.get("/api/v1/exams/submissions/all", headers=analyst).status_code == 200

    # Super Admin has full access across exam workflows
    assert client.get("/api/v1/exams/papers/vault", headers=super_admin).status_code == 200
    assert client.get("/api/v1/exams/sessions/live", headers=super_admin).status_code == 200
    assert client.get("/api/v1/exams/submissions/all", headers=super_admin).status_code == 200
