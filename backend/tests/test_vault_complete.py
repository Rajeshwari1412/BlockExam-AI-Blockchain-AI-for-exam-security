import io
import uuid

import pytest
from fastapi.testclient import TestClient

from app.core.database import Base, SessionLocal, engine
from app.core.vault_crypto import delete_encrypted_file, parse_file_uri, UPLOAD_DIR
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


def test_edit_delete_question_and_draft_paper_lifecycle(client):
    qp_hdr = _login(client, "qp.manager@examsentinel.edu")
    cand_hdr = _login(client, "candidate.01@examsentinel.edu")

    exams = client.get("/api/v1/exams/", headers=qp_hdr).json()
    exam_id = exams[0]["id"]

    # Create draft paper with max_allowed_downloads=1
    code = f"QP-DRAFT-{uuid.uuid4().hex[:6].upper()}"
    created = client.post(
        "/api/v1/exams/papers",
        headers=qp_hdr,
        json={"exam_id": exam_id, "paper_code": code, "watermark_tag": "WM-DRAFT", "max_allowed_downloads": 1},
    )
    assert created.status_code == 200
    paper_id = created.json()["id"]
    assert created.json()["status"] == "DRAFT"

    # Add question -> list manageable -> edit -> delete
    q_add = client.post(
        f"/api/v1/exams/{exam_id}/questions",
        headers=qp_hdr,
        json={
            "exam_id": exam_id,
            "question_text": "Typo qn text?",
            "options_json": '["A", "B"]',
            "correct_answer": "A",
            "marks": 5,
            "difficulty": "EASY",
        },
    )
    assert q_add.status_code == 200
    q_id = q_add.json()["id"]

    # Candidate must be blocked from questions-manage
    assert client.get(f"/api/v1/exams/{exam_id}/questions-manage", headers=cand_hdr).status_code == 403

    q_list = client.get(f"/api/v1/exams/{exam_id}/questions-manage", headers=qp_hdr)
    assert q_list.status_code == 200
    assert any(q["id"] == q_id and q["correct_answer"] == "A" for q in q_list.json())

    q_edit = client.put(
        f"/api/v1/exams/questions/{q_id}",
        headers=qp_hdr,
        json={"question_text": "Fixed question text?", "marks": 10},
    )
    assert q_edit.status_code == 200
    assert q_edit.json()["question_text"] == "Fixed question text?"

    assert client.delete(f"/api/v1/exams/questions/{q_id}", headers=cand_hdr).status_code == 403
    assert client.delete(f"/api/v1/exams/questions/{q_id}", headers=qp_hdr).status_code == 200

    # Delete DRAFT paper works
    assert client.delete(f"/api/v1/exams/papers/{paper_id}", headers=cand_hdr).status_code == 403
    deleted = client.delete(f"/api/v1/exams/papers/{paper_id}", headers=qp_hdr)
    assert deleted.status_code == 200
    assert deleted.json()["deleted_paper_code"] == code


def test_download_limit_and_encrypted_file_upload(client):
    qp_hdr = _login(client, "qp.manager@examsentinel.edu")
    cand_hdr = _login(client, "candidate.01@examsentinel.edu")

    exams = client.get("/api/v1/exams/", headers=qp_hdr).json()
    exam_id = exams[0]["id"]
    code = f"QP-ENC-{uuid.uuid4().hex[:6].upper()}"
    paper = client.post(
        "/api/v1/exams/papers",
        headers=qp_hdr,
        json={"exam_id": exam_id, "paper_code": code, "watermark_tag": "WM-ENC", "max_allowed_downloads": 1},
    ).json()
    paper_id = paper["id"]

    # Reject disallowed extension
    bad = client.post(
        f"/api/v1/exams/papers/{paper_id}/upload-file",
        headers=qp_hdr,
        files={"file": ("malware.exe", io.BytesIO(b"MZ1234"), "application/octet-stream")},
    )
    assert bad.status_code == 400

    # Candidate blocked from upload
    assert (
        client.post(
            f"/api/v1/exams/papers/{paper_id}/upload-file",
            headers=cand_hdr,
            files={"file": ("paper.txt", io.BytesIO(b"secret"), "text/plain")},
        ).status_code
        == 403
    )

    # Upload real PDF bytes -> verify stored bytes are Fernet-encrypted (not plaintext)
    secret_pdf = b"%PDF-1.4\nCONFIDENTIAL EXAM PAPER SECRET CONTENT\n%%EOF"
    up = client.post(
        f"/api/v1/exams/papers/{paper_id}/upload-file",
        headers=qp_hdr,
        files={"file": ("sample_exam.pdf", io.BytesIO(secret_pdf), "application/pdf")},
    )
    assert up.status_code == 200
    file_uri = up.json()["file_uri"]
    stored_name, _ = parse_file_uri(file_uri)
    disk_bytes = (UPLOAD_DIR / stored_name).read_bytes()
    assert b"CONFIDENTIAL EXAM PAPER SECRET CONTENT" not in disk_bytes

    try:
        # First encrypted download succeeds (1 / 1)
        dl1 = client.get(f"/api/v1/exams/papers/{paper_id}/download-file", headers=qp_hdr)
        assert dl1.status_code == 200
        assert dl1.content == secret_pdf
        assert dl1.headers.get("x-content-type-options") == "nosniff"
        assert "WM-ENC" in dl1.headers.get("x-watermark-tag", "")

        # Second download (binary OR text access endpoint) blocked with 403
        assert client.get(f"/api/v1/exams/papers/{paper_id}/download-file", headers=qp_hdr).status_code == 403
        assert client.post(f"/api/v1/exams/papers/access/{paper_id}?action=DOWNLOAD", headers=qp_hdr).status_code == 403

        # VIEW still works when download limit is reached
        assert client.post(f"/api/v1/exams/papers/access/{paper_id}?action=VIEW", headers=qp_hdr).status_code == 200

        # QP Manager CANNOT raise own download limit; Super Admin CAN with audit trail
        assert (
            client.patch(
                f"/api/v1/exams/papers/{paper_id}/download-limit",
                headers=qp_hdr,
                json={"max_allowed_downloads": 5, "reason": "self-bump"},
            ).status_code
            == 403
        )
        sa_hdr = _login(client, "superadmin@examsentinel.edu")
        bump = client.patch(
            f"/api/v1/exams/papers/{paper_id}/download-limit",
            headers=sa_hdr,
            json={"max_allowed_downloads": 2, "reset_count": False, "reason": "Approved replacement download"},
        )
        assert bump.status_code == 200
        assert bump.json()["max_allowed_downloads"] == 2
        assert client.get(f"/api/v1/exams/papers/{paper_id}/download-file", headers=qp_hdr).status_code == 200

        # Sealing prevents deletion
        assert client.post(f"/api/v1/exams/papers/{paper_id}/seal", headers=qp_hdr).status_code == 200
        assert client.delete(f"/api/v1/exams/papers/{paper_id}", headers=qp_hdr).status_code == 400
    finally:
        delete_encrypted_file(file_uri)
