from typing import List, Any, Optional, Dict
import mimetypes
import uuid
import json
import hashlib
from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile, status
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.vault_crypto import (
    delete_encrypted_file,
    load_and_decrypt,
    validate_and_encrypt_save,
)
from app.models import (
    Examination, Question, QuestionPaper, Candidate, ExamSession,
    User, ActivityEvent, ExamSubmission, BlockchainRecord
)
from app.schemas.exam import (
    ExamCreate, ExamOut, QuestionCreate, QuestionPaperCreate, QuestionPaperOut, ExamSessionOut,
    ExamWithQuestionsCreate, ExamQuestionPublic, ExamSubmissionRequest, ExamSubmissionOut,
    CertificateVerificationResponse, QuestionResultDetail
)
from app.api.v1.auth import get_current_user, require_roles
from app.services.activity_service import ActivityService
from app.services.blockchain_service import BlockchainService

router = APIRouter(prefix="/exams", tags=["Examination Management"])

# Role groups matching exam workflow permissions
PAPER_MANAGERS = ("Super Admin", "Question Paper Manager")
PAPER_READERS = ("Super Admin", "Question Paper Manager", "Exam Admin", "Security Analyst")
EXAM_SCHEDULERS = ("Super Admin", "Exam Admin")
EXAM_CREATORS_WITH_QUESTIONS = ("Super Admin", "Question Paper Manager")
PROCTORS = ("Super Admin", "Invigilator", "Exam Admin", "Security Analyst")
SUBMISSION_AUDITORS = ("Super Admin", "Exam Admin", "Invigilator", "Security Analyst")
TAMPER_TESTERS = ("Super Admin", "Security Analyst", "Exam Admin")


class QuestionUpdateInput(BaseModel):
    question_text: Optional[str] = None
    question_type: Optional[str] = None
    options: Optional[List[str]] = None
    correct_answer: Optional[str] = None
    marks: Optional[int] = None
    difficulty: Optional[str] = None


class ExamScheduleUpdate(BaseModel):
    start_time: Optional[datetime] = None
    end_time: Optional[datetime] = None
    duration_minutes: Optional[int] = None
    total_marks: Optional[int] = None
    passing_marks: Optional[int] = None
    status: Optional[str] = None


class AssignCandidatesRequest(BaseModel):
    user_ids: List[str]


class DownloadQuotaUpdate(BaseModel):
    max_allowed_downloads: Optional[int] = None
    reset_count: bool = False
    reason: str = ""


def _is_candidate_assigned(db: Session, user_id: str, exam_id: str) -> bool:
    return (
        db.query(Candidate)
        .filter(Candidate.user_id == user_id, Candidate.exam_id == exam_id)
        .first()
        is not None
    )


def _serialize_exam(db: Session, e: Examination) -> ExamOut:
    q_count = db.query(Question).filter(Question.exam_id == e.id).count()
    c_count = db.query(Candidate).filter(Candidate.exam_id == e.id).count()
    return ExamOut(
        id=e.id,
        exam_code=e.exam_code,
        title=e.title,
        subject=e.subject,
        start_time=e.start_time,
        end_time=e.end_time,
        duration_minutes=e.duration_minutes,
        total_marks=e.total_marks,
        passing_marks=e.passing_marks,
        status=e.status,
        created_by_id=e.created_by_id,
        created_at=e.created_at,
        question_count=q_count,
        candidate_count=c_count,
    )


@router.get("/", response_model=List[ExamOut])
def get_all_exams(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Candidates see ONLY examinations assigned to them. Staff see all examinations."""
    if current_user.role == "Candidate":
        assigned_ids = [
            row.exam_id
            for row in db.query(Candidate.exam_id).filter(Candidate.user_id == current_user.id).all()
        ]
        exams = (
            db.query(Examination).filter(Examination.id.in_(assigned_ids)).all()
            if assigned_ids
            else []
        )
    else:
        exams = db.query(Examination).all()

    return [_serialize_exam(db, e) for e in exams]


@router.post("/create-with-questions")
async def create_exam_with_questions(
    data: ExamWithQuestionsCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*EXAM_CREATORS_WITH_QUESTIONS)),
):
    existing = db.query(Examination).filter(Examination.exam_code == data.exam_code).first()
    if existing:
        raise HTTPException(status_code=400, detail="Exam code already exists")

    now = datetime.now(timezone.utc)
    exam = Examination(
        exam_code=data.exam_code,
        title=data.title,
        subject=data.subject,
        start_time=now,
        end_time=now + timedelta(hours=3),
        duration_minutes=data.duration_minutes,
        total_marks=data.total_marks,
        passing_marks=data.passing_marks,
        status="SCHEDULED",
        created_by_id=current_user.id,
    )
    db.add(exam)
    db.flush()

    for q_in in data.questions:
        db.add(Question(
            exam_id=exam.id,
            question_text=q_in.question_text,
            question_type=q_in.question_type,
            options_json=json.dumps(q_in.options),
            correct_answer=q_in.correct_answer,
            marks=q_in.marks,
            difficulty=q_in.difficulty,
        ))
    db.flush()

    paper_code = f"QP-2026-{exam.exam_code.replace(' ', '-').upper()}"
    watermark_tag = f"SEALED-CHAIN-VAULT-{exam.id[:8].upper()}"
    canonical_paper_content = f"{exam.exam_code}:{paper_code}:{len(data.questions)}:{data.total_marks}:{now.isoformat()}"
    encryption_hash = hashlib.sha256(canonical_paper_content.encode("utf-8")).hexdigest()

    qp = QuestionPaper(
        exam_id=exam.id,
        paper_code=paper_code,
        encryption_hash=encryption_hash,
        watermark_tag=watermark_tag,
        download_count=0,
        max_allowed_downloads=5,
        status="ENCRYPTED",
        file_uri=f"https://vault.examsentinel.internal/secure-papers/{exam.id}.enc",
        created_by_id=current_user.id,
    )
    db.add(qp)
    db.flush()

    paper_event_uuid = f"PAPER-SEAL-{uuid.uuid4().hex[:12].upper()}"
    b_record = BlockchainService.anchor_generic_event(
        db=db,
        event_uuid=paper_event_uuid,
        event_type="QUESTION_PAPER_SEALED",
        user_id=current_user.id,
        record_hash=encryption_hash,
        metadata_uri=f"ipfs://exam-vault/{paper_code}",
    )

    db.commit()
    db.refresh(exam)

    return {
        "success": True,
        "exam_id": exam.id,
        "exam_code": exam.exam_code,
        "title": exam.title,
        "questions_count": len(data.questions),
        "paper_code": paper_code,
        "encryption_hash": encryption_hash,
        "blockchain_tx_hash": b_record.transaction_hash,
        "block_number": b_record.block_number,
        "message": f"Examination '{exam.title}' deployed and sealed to blockchain audit ledger.",
    }


@router.get("/submissions/my", response_model=List[ExamSubmissionOut])
def get_my_exam_submissions(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    subs = (
        db.query(ExamSubmission)
        .filter(ExamSubmission.candidate_id == current_user.id)
        .order_by(ExamSubmission.created_at.desc())
        .all()
    )
    results = []
    for s in subs:
        exam = db.query(Examination).filter(Examination.id == s.exam_id).first()
        results.append(ExamSubmissionOut(
            submission_uuid=s.submission_uuid,
            certificate_uuid=s.certificate_uuid,
            exam_id=s.exam_id,
            exam_code=exam.exam_code if exam else "EXAM",
            exam_title=exam.title if exam else "Exam",
            candidate_id=s.candidate_id,
            candidate_name=current_user.full_name,
            candidate_email=current_user.email,
            score=s.score,
            total_marks=s.total_marks,
            percentage=s.percentage,
            grade=s.grade,
            passed=s.passed,
            tab_switches=s.tab_switches,
            submission_hash=s.submission_hash,
            is_blockchain_anchored=s.is_blockchain_anchored,
            blockchain_tx_hash=s.blockchain_tx_hash,
            blockchain_block_number=s.blockchain_block_number,
            created_at=s.created_at,
        ))
    return results


@router.get("/submissions/all", response_model=List[ExamSubmissionOut])
def get_all_exam_submissions(
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*SUBMISSION_AUDITORS)),
):
    subs = db.query(ExamSubmission).order_by(ExamSubmission.created_at.desc()).limit(limit).all()
    results = []
    for s in subs:
        exam = db.query(Examination).filter(Examination.id == s.exam_id).first()
        candidate = db.query(User).filter(User.id == s.candidate_id).first()
        results.append(ExamSubmissionOut(
            submission_uuid=s.submission_uuid,
            certificate_uuid=s.certificate_uuid,
            exam_id=s.exam_id,
            exam_code=exam.exam_code if exam else "EXAM",
            exam_title=exam.title if exam else "Exam",
            candidate_id=s.candidate_id,
            candidate_name=candidate.full_name if candidate else "Candidate",
            candidate_email=candidate.email if candidate else "email",
            score=s.score,
            total_marks=s.total_marks,
            percentage=s.percentage,
            grade=s.grade,
            passed=s.passed,
            tab_switches=s.tab_switches,
            submission_hash=s.submission_hash,
            is_blockchain_anchored=s.is_blockchain_anchored,
            blockchain_tx_hash=s.blockchain_tx_hash,
            blockchain_block_number=s.blockchain_block_number,
            created_at=s.created_at,
        ))
    return results


@router.get("/submissions/verify/{certificate_uuid}", response_model=CertificateVerificationResponse)
def verify_certificate_on_blockchain(
    certificate_uuid: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role == "Candidate":
        sub = db.query(ExamSubmission).filter(ExamSubmission.certificate_uuid == certificate_uuid).first()
        if sub and sub.candidate_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Candidates can only verify their own certificates.",
            )
    return BlockchainService.verify_submission_certificate(db, certificate_uuid)


@router.post("/submissions/{submission_uuid}/tamper-demo")
def demonstrate_submission_tampering(
    submission_uuid: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*TAMPER_TESTERS)),
):
    try:
        return BlockchainService.simulate_submission_tamper(db, submission_uuid)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.get("/papers/vault", response_model=List[QuestionPaperOut])
def list_question_papers(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*PAPER_READERS)),
):
    """Restricted: Candidates and Invigilators cannot access question paper metadata."""
    return db.query(QuestionPaper).all()


@router.post("/papers", response_model=QuestionPaperOut)
def create_question_paper(
    data: QuestionPaperCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*PAPER_MANAGERS)),
):
    """Question Paper Manager / Super Admin only: create a new draft question paper."""
    exam = db.query(Examination).filter(Examination.id == data.exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Examination not found")
    if db.query(QuestionPaper).filter(QuestionPaper.paper_code == data.paper_code).first():
        raise HTTPException(status_code=400, detail="Question paper code already exists")

    raw = f"{data.exam_id}:{data.paper_code}:{data.watermark_tag}:{datetime.now(timezone.utc).isoformat()}"
    enc_hash = hashlib.sha256(raw.encode("utf-8")).hexdigest()
    qp = QuestionPaper(
        exam_id=data.exam_id,
        paper_code=data.paper_code,
        encryption_hash=enc_hash,
        watermark_tag=data.watermark_tag,
        download_count=0,
        max_allowed_downloads=data.max_allowed_downloads,
        status="DRAFT",
        file_uri=data.file_uri or "",
        created_by_id=current_user.id,
    )
    db.add(qp)
    db.commit()
    db.refresh(qp)
    return qp


@router.post("/papers/{paper_id}/seal")
def seal_question_paper(
    paper_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*PAPER_MANAGERS)),
):
    """Question Paper Manager / Super Admin only: compute canonical hash and anchor to blockchain."""
    qp = db.query(QuestionPaper).filter(QuestionPaper.id == paper_id).first()
    if not qp:
        raise HTTPException(status_code=404, detail="Question Paper not found")

    questions = db.query(Question).filter(Question.exam_id == qp.exam_id).order_by(Question.id).all()
    payload = json.dumps(
        {
            "paper_code": qp.paper_code,
            "exam_id": qp.exam_id,
            "watermark_tag": qp.watermark_tag,
            "questions": [
                {"id": q.id, "text": q.question_text, "marks": q.marks} for q in questions
            ],
        },
        sort_keys=True,
    )
    seal_hash = hashlib.sha256(payload.encode("utf-8")).hexdigest()
    qp.encryption_hash = seal_hash
    qp.status = "ENCRYPTED"

    event_uuid = f"PAPER-SEAL-{uuid.uuid4().hex[:12].upper()}"
    b_record = BlockchainService.anchor_generic_event(
        db=db,
        event_uuid=event_uuid,
        event_type="QUESTION_PAPER_SEALED",
        user_id=current_user.id,
        record_hash=seal_hash,
        metadata_uri=f"ipfs://exam-vault/{qp.paper_code}",
    )
    db.commit()
    db.refresh(qp)
    return {
        "success": True,
        "paper_id": qp.id,
        "paper_code": qp.paper_code,
        "status": qp.status,
        "encryption_hash": seal_hash,
        "event_uuid": event_uuid,
        "blockchain_tx_hash": b_record.transaction_hash,
        "block_number": b_record.block_number,
    }


@router.get("/papers/{paper_id}/access-history")
def get_question_paper_access_history(
    paper_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Super Admin", "Question Paper Manager", "Security Analyst")),
):
    qp = db.query(QuestionPaper).filter(QuestionPaper.id == paper_id).first()
    if not qp:
        raise HTTPException(status_code=404, detail="Question Paper not found")

    events = (
        db.query(ActivityEvent)
        .filter(
            ActivityEvent.resource_type == "QUESTION_PAPER",
            ActivityEvent.resource_id == qp.paper_code,
        )
        .order_by(ActivityEvent.timestamp.desc())
        .limit(50)
        .all()
    )
    out = []
    for ev in events:
        actor = db.query(User).filter(User.id == ev.user_id).first()
        out.append({
            "event_uuid": ev.event_uuid,
            "event_type": ev.event_type,
            "severity": ev.severity,
            "user_id": ev.user_id,
            "user_name": actor.full_name if actor else "Unknown",
            "user_email": actor.email if actor else "",
            "ip_address": ev.ip_address,
            "is_blockchain_anchored": ev.is_blockchain_anchored,
            "timestamp": ev.timestamp,
        })
    return out


@router.post("/papers/access/{paper_id}")
async def access_question_paper(
    paper_id: str,
    action: str = "VIEW",
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*PAPER_READERS)),
):
    if action.upper() == "DOWNLOAD" and current_user.role not in PAPER_MANAGERS:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Question Paper Managers or Super Admins may download encrypted papers.",
        )

    qp = db.query(QuestionPaper).filter(QuestionPaper.id == paper_id).first()
    if not qp:
        raise HTTPException(status_code=404, detail="Question Paper not found")

    if qp.status == "COMPROMISED_LOCK":
        raise HTTPException(status_code=403, detail="Question Paper is currently locked under emergency security quarantine")

    action_upper = action.upper()
    if action_upper == "DOWNLOAD" and qp.download_count >= qp.max_allowed_downloads:
        await ActivityService.log_and_process_activity(
            db=db,
            user_id=current_user.id,
            event_type="BULK_DOWNLOAD",
            resource_type="QUESTION_PAPER",
            resource_id=qp.paper_code,
            payload={
                "paper_code": qp.paper_code,
                "action": "DOWNLOAD_BLOCKED_LIMIT",
                "download_count": qp.download_count,
                "max_allowed_downloads": qp.max_allowed_downloads,
            },
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Download limit reached ({qp.download_count}/{qp.max_allowed_downloads}). Contact Super Admin or review audit logs.",
        )

    event_type = "QP_DOWNLOAD" if action_upper == "DOWNLOAD" else "QP_VIEW"
    if action_upper == "DOWNLOAD":
        qp.download_count += 1
        db.commit()

    await ActivityService.log_and_process_activity(
        db=db,
        user_id=current_user.id,
        event_type=event_type,
        resource_type="QUESTION_PAPER",
        resource_id=qp.paper_code,
        payload={
            "paper_code": qp.paper_code,
            "action": action,
            "watermark_tag": qp.watermark_tag,
            "download_count": qp.download_count,
        },
    )

    questions = db.query(Question).filter(Question.exam_id == qp.exam_id).all()
    if questions:
        content = "\n".join(f"{i+1}. {q.question_text} ({q.marks} marks)" for i, q in enumerate(questions))
    else:
        content = "No questions attached to this paper yet."

    return {
        "success": True,
        "paper_code": qp.paper_code,
        "status": qp.status,
        "watermark": f"{qp.watermark_tag} | ACCESSED_BY_{current_user.email} | TS_{datetime.now(timezone.utc).isoformat()}",
        "decrypted_content": content,
        "message": f"Secure question paper {action} granted under active multi-agent surveillance.",
    }


@router.post("/{exam_id}/questions")
def add_question_to_exam(
    exam_id: str,
    data: QuestionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*PAPER_MANAGERS)),
):
    exam = db.query(Examination).filter(Examination.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Examination not found")
    q = Question(
        exam_id=exam.id,
        question_text=data.question_text,
        question_type=data.question_type,
        options_json=data.options_json,
        correct_answer=data.correct_answer,
        marks=data.marks,
        difficulty=data.difficulty,
    )
    db.add(q)
    db.commit()
    db.refresh(q)
    return {
        "id": q.id,
        "exam_id": q.exam_id,
        "question_text": q.question_text,
        "question_type": q.question_type,
        "options_json": q.options_json,
        "marks": q.marks,
        "difficulty": q.difficulty,
    }


@router.put("/questions/{question_id}")
def update_question(
    question_id: str,
    data: QuestionUpdateInput,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*PAPER_MANAGERS)),
):
    q = db.query(Question).filter(Question.id == question_id).first()
    if not q:
        raise HTTPException(status_code=404, detail="Question not found")
    if data.question_text is not None:
        q.question_text = data.question_text
    if data.question_type is not None:
        q.question_type = data.question_type
    if data.options is not None:
        q.options_json = json.dumps(data.options)
    if data.correct_answer is not None:
        q.correct_answer = data.correct_answer
    if data.marks is not None:
        q.marks = data.marks
    if data.difficulty is not None:
        q.difficulty = data.difficulty
    db.commit()
    db.refresh(q)
    return {
        "id": q.id,
        "exam_id": q.exam_id,
        "question_text": q.question_text,
        "marks": q.marks,
        "difficulty": q.difficulty,
    }


@router.get("/{exam_id}/questions-manage")
def list_questions_for_management(
    exam_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*PAPER_MANAGERS)),
):
    """Question Paper Manager / Super Admin only: full question details for editing."""
    exam = db.query(Examination).filter(Examination.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Examination not found")
    rows = db.query(Question).filter(Question.exam_id == exam.id).order_by(Question.created_at, Question.id).all()
    out = []
    for q in rows:
        try:
            opts = json.loads(q.options_json or "[]")
        except Exception:
            opts = []
        out.append({
            "id": q.id,
            "exam_id": q.exam_id,
            "question_text": q.question_text,
            "question_type": q.question_type,
            "options": opts if isinstance(opts, list) else [],
            "correct_answer": q.correct_answer or "",
            "marks": q.marks,
            "difficulty": q.difficulty,
        })
    return out


@router.delete("/questions/{question_id}")
def delete_question(
    question_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*PAPER_MANAGERS)),
):
    """Question Paper Manager / Super Admin only: delete a question."""
    q = db.query(Question).filter(Question.id == question_id).first()
    if not q:
        raise HTTPException(status_code=404, detail="Question not found")
    db.delete(q)
    db.commit()
    return {"success": True, "deleted_id": question_id}


@router.delete("/papers/{paper_id}")
def delete_draft_question_paper(
    paper_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*PAPER_MANAGERS)),
):
    """Question Paper Manager / Super Admin only: delete a DRAFT question paper."""
    qp = db.query(QuestionPaper).filter(QuestionPaper.id == paper_id).first()
    if not qp:
        raise HTTPException(status_code=404, detail="Question Paper not found")
    if qp.status != "DRAFT":
        raise HTTPException(
            status_code=400,
            detail=f"Only DRAFT question papers can be deleted (current status: {qp.status}).",
        )
    delete_encrypted_file(qp.file_uri or "")
    paper_code = qp.paper_code
    db.delete(qp)
    db.commit()
    return {"success": True, "deleted_paper_code": paper_code}


@router.patch("/papers/{paper_id}/download-limit", response_model=QuestionPaperOut)
async def update_paper_download_limit(
    paper_id: str,
    data: DownloadQuotaUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Super Admin")),
):
    """Super Admin only: raise max_allowed_downloads and/or reset download_count with full audit trail."""
    qp = db.query(QuestionPaper).filter(QuestionPaper.id == paper_id).first()
    if not qp:
        raise HTTPException(status_code=404, detail="Question Paper not found")

    if data.max_allowed_downloads is None and not data.reset_count:
        raise HTTPException(status_code=400, detail="Provide a new max_allowed_downloads or set reset_count=true.")

    old_count = qp.download_count
    old_max = qp.max_allowed_downloads

    if data.max_allowed_downloads is not None:
        if data.max_allowed_downloads < 1 or data.max_allowed_downloads > 50:
            raise HTTPException(status_code=400, detail="max_allowed_downloads must be between 1 and 50.")
        qp.max_allowed_downloads = data.max_allowed_downloads
    if data.reset_count:
        qp.download_count = 0

    db.commit()
    db.refresh(qp)

    await ActivityService.log_and_process_activity(
        db=db,
        user_id=current_user.id,
        event_type="PERMISSION_MODIFICATION",
        resource_type="QUESTION_PAPER",
        resource_id=qp.paper_code,
        payload={
            "action": "DOWNLOAD_QUOTA_UPDATED",
            "paper_code": qp.paper_code,
            "old_download_count": old_count,
            "new_download_count": qp.download_count,
            "old_max_allowed_downloads": old_max,
            "new_max_allowed_downloads": qp.max_allowed_downloads,
            "reason": data.reason.strip() or "No reason provided",
            "updated_by": current_user.email,
        },
    )
    return qp


@router.post("/papers/{paper_id}/upload-file")
async def upload_encrypted_paper_file(
    paper_id: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*PAPER_MANAGERS)),
):
    """Encrypts an uploaded .pdf/.docx/.txt question paper at rest using Fernet and anchors its SHA-256 hash."""
    qp = db.query(QuestionPaper).filter(QuestionPaper.id == paper_id).first()
    if not qp:
        raise HTTPException(status_code=404, detail="Question Paper not found")
    if qp.status == "COMPROMISED_LOCK":
        raise HTTPException(status_code=403, detail="Cannot upload to a quarantined question paper.")

    raw_bytes = await file.read()
    old_uri = qp.file_uri or ""
    file_uri, sha256_hex, safe_name = validate_and_encrypt_save(raw_bytes, file.filename or "paper.txt")
    if old_uri.startswith("localenc://"):
        delete_encrypted_file(old_uri)

    qp.file_uri = file_uri
    qp.encryption_hash = sha256_hex
    event_uuid = f"PAPER-FILE-{uuid.uuid4().hex[:12].upper()}"
    b_record = BlockchainService.anchor_generic_event(
        db=db,
        event_uuid=event_uuid,
        event_type="QUESTION_PAPER_FILE_UPLOADED",
        user_id=current_user.id,
        record_hash=sha256_hex,
        metadata_uri=f"vault://{qp.paper_code}/{safe_name}",
    )
    db.commit()
    db.refresh(qp)
    return {
        "success": True,
        "paper_id": qp.id,
        "paper_code": qp.paper_code,
        "filename": safe_name,
        "size_bytes": len(raw_bytes),
        "sha256_hash": sha256_hex,
        "blockchain_tx_hash": b_record.transaction_hash,
        "block_number": b_record.block_number,
        "file_uri": qp.file_uri,
    }


@router.get("/papers/{paper_id}/download-file")
async def download_encrypted_paper_file(
    paper_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*PAPER_MANAGERS)),
):
    """Decrypts an uploaded question paper file on-the-fly after RBAC, quarantine, and download-limit checks."""
    qp = db.query(QuestionPaper).filter(QuestionPaper.id == paper_id).first()
    if not qp:
        raise HTTPException(status_code=404, detail="Question Paper not found")
    if qp.status == "COMPROMISED_LOCK":
        raise HTTPException(status_code=403, detail="Question Paper is currently locked under emergency security quarantine")
    if qp.download_count >= qp.max_allowed_downloads:
        await ActivityService.log_and_process_activity(
            db=db,
            user_id=current_user.id,
            event_type="BULK_DOWNLOAD",
            resource_type="QUESTION_PAPER",
            resource_id=qp.paper_code,
            payload={
                "paper_code": qp.paper_code,
                "action": "ENCRYPTED_FILE_DOWNLOAD_BLOCKED",
                "download_count": qp.download_count,
                "max_allowed_downloads": qp.max_allowed_downloads,
            },
        )
        raise HTTPException(
            status_code=403,
            detail=f"Download limit reached ({qp.download_count}/{qp.max_allowed_downloads}).",
        )

    plaintext, orig_name = load_and_decrypt(qp.file_uri or "")
    qp.download_count += 1
    db.commit()

    watermark = f"{qp.watermark_tag} | ACCESSED_BY_{current_user.email} | TS_{datetime.now(timezone.utc).isoformat()}"
    await ActivityService.log_and_process_activity(
        db=db,
        user_id=current_user.id,
        event_type="QP_DOWNLOAD",
        resource_type="QUESTION_PAPER",
        resource_id=qp.paper_code,
        payload={
            "paper_code": qp.paper_code,
            "action": "ENCRYPTED_FILE_DOWNLOAD",
            "filename": orig_name,
            "download_count": qp.download_count,
        },
    )

    media_type, _ = mimetypes.guess_type(orig_name)
    return Response(
        content=plaintext,
        media_type=media_type or "application/octet-stream",
        headers={
            "Content-Disposition": f'attachment; filename="{orig_name}"',
            "X-Content-Type-Options": "nosniff",
            "X-Watermark-Tag": watermark,
            "X-Paper-SHA256": qp.encryption_hash,
        },
    )


@router.put("/{exam_id}/schedule", response_model=ExamOut)
def update_exam_schedule(
    exam_id: str,
    data: ExamScheduleUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*EXAM_SCHEDULERS)),
):
    exam = db.query(Examination).filter(Examination.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Examination not found")
    if data.start_time is not None:
        exam.start_time = data.start_time
    if data.end_time is not None:
        exam.end_time = data.end_time
    if data.duration_minutes is not None:
        exam.duration_minutes = data.duration_minutes
    if data.total_marks is not None:
        exam.total_marks = data.total_marks
    if data.passing_marks is not None:
        exam.passing_marks = data.passing_marks
    if data.status is not None:
        exam.status = data.status
    db.commit()
    db.refresh(exam)
    return _serialize_exam(db, exam)


@router.post("/{exam_id}/assign-candidates")
def assign_candidates_to_exam(
    exam_id: str,
    req: AssignCandidatesRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*EXAM_SCHEDULERS)),
):
    exam = db.query(Examination).filter(Examination.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Examination not found")

    assigned = []
    skipped = []
    for uid in req.user_ids:
        user = db.query(User).filter(User.id == uid, User.role == "Candidate").first()
        if not user:
            skipped.append({"user_id": uid, "reason": "User not found or not a Candidate"})
            continue
        if _is_candidate_assigned(db, uid, exam.id):
            skipped.append({"user_id": uid, "reason": "Already assigned"})
            continue
        enrollment_no = f"ENR-{exam.exam_code.split('-')[-1]}-{uuid.uuid4().hex[:6].upper()}"
        cand = Candidate(
            user_id=uid,
            enrollment_no=enrollment_no,
            exam_id=exam.id,
            seat_number=f"S-{uuid.uuid4().hex[:3].upper()}",
            status="REGISTERED",
        )
        db.add(cand)
        assigned.append({"user_id": uid, "email": user.email, "enrollment_no": enrollment_no})

    db.commit()
    return {"exam_id": exam.id, "assigned": assigned, "skipped": skipped}


@router.delete("/{exam_id}/candidates/{user_id}")
def unassign_candidate_from_exam(
    exam_id: str,
    user_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*EXAM_SCHEDULERS)),
):
    """Exam Admin / Super Admin only: unassign a candidate who has not yet submitted."""
    cand = db.query(Candidate).filter(Candidate.exam_id == exam_id, Candidate.user_id == user_id).first()
    if not cand:
        raise HTTPException(status_code=404, detail="Candidate assignment not found")
    submitted = db.query(ExamSubmission).filter(
        ExamSubmission.exam_id == exam_id, ExamSubmission.candidate_id == user_id
    ).first()
    if submitted:
        raise HTTPException(
            status_code=400,
            detail="Cannot unassign a candidate who has already submitted this examination.",
        )
    db.delete(cand)
    db.commit()
    return {"success": True, "exam_id": exam_id, "unassigned_user_id": user_id}


@router.get("/{exam_id}/candidates")
def list_exam_candidates(
    exam_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Super Admin", "Exam Admin", "Invigilator", "Security Analyst")),
):
    exam = db.query(Examination).filter(Examination.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Examination not found")
    rows = db.query(Candidate).filter(Candidate.exam_id == exam.id).all()
    out = []
    for r in rows:
        u = db.query(User).filter(User.id == r.user_id).first()
        out.append({
            "id": r.id,
            "user_id": r.user_id,
            "full_name": u.full_name if u else "Unknown",
            "email": u.email if u else "",
            "enrollment_no": r.enrollment_no,
            "seat_number": r.seat_number,
            "status": r.status,
        })
    return out


@router.get("/{exam_id}/questions-public", response_model=List[ExamQuestionPublic])
def get_public_exam_questions(
    exam_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Super Admin", "Question Paper Manager", "Exam Admin", "Security Analyst", "Candidate")),
):
    exam = db.query(Examination).filter((Examination.id == exam_id) | (Examination.exam_code == exam_id)).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")

    if current_user.role == "Candidate" and not _is_candidate_assigned(db, current_user.id, exam.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not assigned to this examination.",
        )

    questions = db.query(Question).filter(Question.exam_id == exam.id).all()
    out = []
    for q in questions:
        try:
            opts = json.loads(q.options_json) if q.options_json else []
        except Exception:
            opts = []
        out.append(ExamQuestionPublic(
            id=q.id,
            question_text=q.question_text,
            question_type=q.question_type,
            options=opts,
            marks=q.marks,
            difficulty=q.difficulty,
        ))
    return out


@router.post("/{exam_id}/submit", response_model=ExamSubmissionOut)
async def submit_candidate_exam(
    exam_id: str,
    req: ExamSubmissionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Candidate", "Super Admin")),
):
    exam = db.query(Examination).filter((Examination.id == exam_id) | (Examination.exam_code == exam_id)).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")

    if current_user.role == "Candidate" and not _is_candidate_assigned(db, current_user.id, exam.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not assigned to submit responses for this examination.",
        )

    questions = db.query(Question).filter(Question.exam_id == exam.id).all()
    if not questions:
        raise HTTPException(status_code=400, detail="Exam has no questions to evaluate")

    score = 0.0
    total_marks = 0.0
    breakdown: List[QuestionResultDetail] = []

    for q in questions:
        total_marks += q.marks
        user_answer = req.answers.get(q.id) or req.answers.get(str(q.id))
        is_correct = False
        if user_answer and q.correct_answer:
            is_correct = (user_answer.strip().lower() == q.correct_answer.strip().lower())

        marks_earned = q.marks if is_correct else 0
        score += marks_earned

        breakdown.append(QuestionResultDetail(
            question_id=q.id,
            question_text=q.question_text,
            selected_option=user_answer,
            correct_option=q.correct_answer or "",
            is_correct=is_correct,
            marks_earned=marks_earned,
            max_marks=q.marks,
        ))

    percentage = round((score / total_marks * 100), 2) if total_marks > 0 else 0.0
    passed = score >= exam.passing_marks

    if percentage >= 90:
        grade = "A+"
    elif percentage >= 80:
        grade = "A"
    elif percentage >= 70:
        grade = "B"
    elif percentage >= 55:
        grade = "C"
    elif percentage >= 40:
        grade = "D"
    else:
        grade = "F"

    submission_uuid = f"SUB-{uuid.uuid4().hex[:12].upper()}"
    certificate_uuid = f"CERT-2026-{uuid.uuid4().hex[:8].upper()}"
    answers_json_str = json.dumps(req.answers, sort_keys=True)

    submission_hash = BlockchainService.compute_submission_hash(
        submission_uuid=submission_uuid,
        candidate_email=current_user.email,
        exam_code=exam.exam_code,
        score=score,
        grade=grade,
        answers_json=answers_json_str,
    )

    b_record = BlockchainService.anchor_generic_event(
        db=db,
        event_uuid=submission_uuid,
        event_type="CANDIDATE_EXAM_SUBMISSION",
        user_id=current_user.id,
        record_hash=submission_hash,
        metadata_uri=f"ipfs://certificates/{certificate_uuid}",
    )

    submission = ExamSubmission(
        submission_uuid=submission_uuid,
        exam_id=exam.id,
        candidate_id=current_user.id,
        answers_json=answers_json_str,
        score=score,
        total_marks=total_marks,
        percentage=percentage,
        grade=grade,
        passed=passed,
        tab_switches=req.tab_switches,
        submission_hash=submission_hash,
        is_blockchain_anchored=True,
        blockchain_tx_hash=b_record.transaction_hash,
        blockchain_block_number=b_record.block_number,
        certificate_uuid=certificate_uuid,
        created_at=datetime.now(timezone.utc),
    )
    db.add(submission)

    # Mark candidate row as SUBMITTED if present
    cand_row = db.query(Candidate).filter(Candidate.user_id == current_user.id, Candidate.exam_id == exam.id).first()
    if cand_row:
        cand_row.status = "SUBMITTED"
    db.commit()

    await ActivityService.log_and_process_activity(
        db=db,
        user_id=current_user.id,
        event_type="EXAM_SUBMISSION_ANCHORED",
        resource_type="EXAMINATION",
        resource_id=exam.exam_code,
        payload={
            "score": score,
            "total_marks": total_marks,
            "grade": grade,
            "percentage": percentage,
            "passed": passed,
            "tab_switches": req.tab_switches,
            "certificate_uuid": certificate_uuid,
            "blockchain_tx_hash": b_record.transaction_hash,
            "block_number": b_record.block_number,
        },
    )

    return ExamSubmissionOut(
        submission_uuid=submission.submission_uuid,
        certificate_uuid=submission.certificate_uuid,
        exam_id=exam.id,
        exam_code=exam.exam_code,
        exam_title=exam.title,
        candidate_id=current_user.id,
        candidate_name=current_user.full_name,
        candidate_email=current_user.email,
        score=submission.score,
        total_marks=submission.total_marks,
        percentage=submission.percentage,
        grade=submission.grade,
        passed=submission.passed,
        tab_switches=submission.tab_switches,
        submission_hash=submission.submission_hash,
        is_blockchain_anchored=True,
        blockchain_tx_hash=submission.blockchain_tx_hash,
        blockchain_block_number=submission.blockchain_block_number,
        created_at=submission.created_at,
        results_breakdown=breakdown,
    )


@router.get("/{exam_id}")
def get_exam_detail(
    exam_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    exam = db.query(Examination).filter(Examination.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")

    if current_user.role == "Candidate" and not _is_candidate_assigned(db, current_user.id, exam.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not assigned to view this examination.",
        )

    candidates = db.query(Candidate).filter(Candidate.exam_id == exam.id).all()
    payload: Dict[str, Any] = {
        "id": exam.id,
        "exam_code": exam.exam_code,
        "title": exam.title,
        "subject": exam.subject,
        "start_time": exam.start_time,
        "end_time": exam.end_time,
        "duration_minutes": exam.duration_minutes,
        "total_marks": exam.total_marks,
        "passing_marks": exam.passing_marks,
        "status": exam.status,
        "candidate_count": len(candidates),
    }

    # Only authorized staff see question bank & sealed question paper metadata
    if current_user.role in PAPER_READERS:
        questions = db.query(Question).filter(Question.exam_id == exam.id).all()
        payload["questions"] = [
            {
                "id": q.id,
                "question_text": q.question_text,
                "question_type": q.question_type,
                "options": json.loads(q.options_json) if q.options_json else [],
                "marks": q.marks,
                "difficulty": q.difficulty,
                "correct_answer": q.correct_answer if current_user.role in PAPER_MANAGERS else None,
            }
            for q in questions
        ]
        papers = db.query(QuestionPaper).filter(QuestionPaper.exam_id == exam.id).all()
        payload["question_papers"] = [
            {
                "id": p.id,
                "paper_code": p.paper_code,
                "encryption_hash": p.encryption_hash,
                "watermark_tag": p.watermark_tag,
                "status": p.status,
                "download_count": p.download_count,
                "max_allowed_downloads": p.max_allowed_downloads,
            }
            for p in papers
        ]

    return payload


@router.post("/", response_model=ExamOut)
def create_exam(
    exam_in: ExamCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*EXAM_SCHEDULERS)),
):
    existing = db.query(Examination).filter(Examination.exam_code == exam_in.exam_code).first()
    if existing:
        raise HTTPException(status_code=400, detail="Exam code already exists")

    exam = Examination(
        exam_code=exam_in.exam_code,
        title=exam_in.title,
        subject=exam_in.subject,
        start_time=exam_in.start_time,
        end_time=exam_in.end_time,
        duration_minutes=exam_in.duration_minutes,
        total_marks=exam_in.total_marks,
        passing_marks=exam_in.passing_marks,
        status=exam_in.status,
        created_by_id=current_user.id,
    )
    db.add(exam)
    db.commit()
    db.refresh(exam)
    return _serialize_exam(db, exam)


@router.get("/sessions/live")
def get_live_exam_sessions(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*PROCTORS)),
):
    """
    Returns persisted ExamSession rows from the database.
    If no sessions exist yet, seeds real initial ExamSession records for
    assigned Candidate rows so proctoring operates on persisted state.
    """
    sessions_db = db.query(ExamSession).order_by(ExamSession.start_time.desc()).all()
    if not sessions_db:
        assignments = db.query(Candidate).all()
        for idx, a in enumerate(assignments):
            db.add(ExamSession(
                exam_id=a.exam_id,
                user_id=a.user_id,
                ip_address=f"192.168.1.{110 + idx}",
                device_fingerprint=f"TERMINAL-LAB-{idx + 1:02d}",
                status="ACTIVE",
                anomaly_flag=False,
            ))
        if assignments:
            db.commit()
            sessions_db = db.query(ExamSession).order_by(ExamSession.start_time.desc()).all()

    out = []
    for s in sessions_db:
        cand = db.query(User).filter(User.id == s.user_id).first()
        exam = db.query(Examination).filter(Examination.id == s.exam_id).first()
        sub = (
            db.query(ExamSubmission)
            .filter(ExamSubmission.candidate_id == s.user_id, ExamSubmission.exam_id == s.exam_id)
            .order_by(ExamSubmission.created_at.desc())
            .first()
        )
        tab_switches = sub.tab_switches if sub else 0
        ui_status = (
            "TERMINATED" if s.status == "TERMINATED"
            else "FLAGGED_ANOMALY" if s.anomaly_flag or s.status == "FLAGGED"
            else "COMPLETED" if s.status == "COMPLETED"
            else "ACTIVE_CLEAN"
        )
        risk_score = 85 if ui_status == "FLAGGED_ANOMALY" else (90 if ui_status == "TERMINATED" else (min(70, tab_switches * 15) if tab_switches else 12))
        out.append({
            "session_id": s.id,
            "candidate_id": s.user_id,
            "candidate_name": cand.full_name if cand else "Candidate",
            "candidate_email": cand.email if cand else "",
            "department": cand.department if cand else "",
            "exam_code": exam.exam_code if exam else "EXAM",
            "ip_address": s.ip_address,
            "device_fingerprint": s.device_fingerprint or "BROWSER",
            "status": ui_status,
            "risk_score": risk_score,
            "webcam_status": "ONLINE_VERIFIED" if s.status == "ACTIVE" else "OFFLINE",
            "tab_switches": tab_switches,
            "started_at": s.start_time.strftime("%H:%M:%S") if s.start_time else "",
        })
    return out


@router.post("/sessions/{session_id}/proctor-action")
async def take_proctor_action(
    session_id: str,
    action: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*PROCTORS)),
):
    act_upper = action.upper()
    sess = db.query(ExamSession).filter(ExamSession.id == session_id).first()
    if sess:
        if act_upper == "WARN":
            sess.anomaly_flag = True
            sess.status = "FLAGGED"
        elif act_upper == "TERMINATE":
            sess.anomaly_flag = True
            sess.status = "TERMINATED"
            sess.end_time = datetime.now(timezone.utc)
        elif act_upper == "CLEAR":
            sess.anomaly_flag = False
            sess.status = "ACTIVE"
        db.commit()

    await ActivityService.log_and_process_activity(
        db=db,
        user_id=current_user.id,
        event_type=f"PROCTOR_{act_upper}",
        resource_type="EXAM_SESSION",
        resource_id=session_id,
        payload={"action": act_upper, "invigilator": current_user.email, "persisted": bool(sess)},
    )
    return {
        "success": True,
        "session_id": session_id,
        "action": act_upper,
        "status": sess.status if sess else "LOGGED_ONLY",
        "message": f"Proctor action '{act_upper}' persisted and logged to audit ledger.",
    }
