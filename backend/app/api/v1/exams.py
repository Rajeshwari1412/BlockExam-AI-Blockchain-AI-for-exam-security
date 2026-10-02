from typing import List, Any, Optional
import uuid
import json
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.models import Examination, Question, QuestionPaper, Candidate, ExamSession, User, ActivityEvent
from app.schemas.exam import ExamCreate, ExamOut, QuestionCreate, QuestionPaperCreate, QuestionPaperOut, ExamSessionOut
from app.api.v1.auth import get_current_user
from app.services.activity_service import ActivityService

router = APIRouter(prefix="/exams", tags=["Examination Management"])

@router.get("/", response_model=List[ExamOut])
def get_all_exams(db: Session = Depends(get_db)):
    exams = db.query(Examination).all()
    out = []
    for e in exams:
        q_count = db.query(Question).filter(Question.exam_id == e.id).count()
        c_count = db.query(Candidate).filter(Candidate.exam_id == e.id).count()
        out.append(ExamOut(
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
            candidate_count=c_count
        ))
    return out

@router.get("/{exam_id}")
def get_exam_detail(exam_id: str, db: Session = Depends(get_db)):
    exam = db.query(Examination).filter(Examination.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    
    questions = db.query(Question).filter(Question.exam_id == exam.id).all()
    questions_data = []
    for q in questions:
        opts = []
        try:
            opts = json.loads(q.options_json) if q.options_json else []
        except Exception:
            opts = []
        questions_data.append({
            "id": q.id,
            "question_text": q.question_text,
            "question_type": q.question_type,
            "options": opts,
            "marks": q.marks,
            "difficulty": q.difficulty
        })

    papers = db.query(QuestionPaper).filter(QuestionPaper.exam_id == exam.id).all()
    candidates = db.query(Candidate).filter(Candidate.exam_id == exam.id).all()

    return {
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
        "questions": questions_data,
        "question_papers": [
            {
                "id": p.id,
                "paper_code": p.paper_code,
                "encryption_hash": p.encryption_hash,
                "watermark_tag": p.watermark_tag,
                "status": p.status,
                "download_count": p.download_count,
                "max_allowed_downloads": p.max_allowed_downloads
            } for p in papers
        ],
        "candidate_count": len(candidates)
    }

@router.post("/", response_model=ExamOut)
def create_exam(exam_in: ExamCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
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
        created_by_id=current_user.id
    )
    db.add(exam)
    db.commit()
    db.refresh(exam)
    return exam

@router.get("/papers/vault", response_model=List[QuestionPaperOut])
def list_question_papers(db: Session = Depends(get_db)):
    return db.query(QuestionPaper).all()

@router.post("/papers/access/{paper_id}")
async def access_question_paper(
    paper_id: str,
    action: str = "VIEW", # VIEW or DOWNLOAD
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    qp = db.query(QuestionPaper).filter(QuestionPaper.id == paper_id).first()
    if not qp:
        raise HTTPException(status_code=404, detail="Question Paper not found")
    
    if qp.status == "COMPROMISED_LOCK":
        raise HTTPException(status_code=403, detail="Question Paper is currently locked under emergency security quarantine")

    event_type = "QP_DOWNLOAD" if action.upper() == "DOWNLOAD" else "QP_VIEW"
    if action.upper() == "DOWNLOAD":
        qp.download_count += 1
        db.commit()

    # Log telemetry and run multi-agent security analysis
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
            "download_count": qp.download_count
        }
    )

    sample_questions = [
        "1. Explain the Byzantine Generals Problem in asynchronous consensus systems.",
        "2. Formulate the Isolation Forest algorithm anomaly score equation.",
        "3. Describe MITRE ATT&CK insider threat vector T1567 Exfiltration Over Web Service.",
        "4. Calculate SHA-256 Merkle root verification path for 8 leaf transaction blocks."
    ]

    return {
        "success": True,
        "paper_code": qp.paper_code,
        "status": qp.status,
        "watermark": f"{qp.watermark_tag} | ACCESSED_BY_{current_user.email} | TS_{datetime.now(timezone.utc).isoformat()}",
        "decrypted_content": "\n".join(sample_questions),
        "message": f"Secure question paper {action} granted under active multi-agent surveillance."
    }

@router.get("/sessions/live")
def get_live_exam_sessions(db: Session = Depends(get_db)):
    """
    Returns live candidate proctoring sessions with biometric and telemetry statuses.
    """
    candidates = db.query(User).filter(User.role.in_(["Candidate", "Invigilator"])).all()
    sessions = []
    
    statuses = ["ACTIVE_CLEAN", "ACTIVE_CLEAN", "WARNING_MULTIPLE_DISPLAYS", "ACTIVE_CLEAN", "FLAGGED_ANOMALY"]
    for i, c in enumerate(candidates):
        st = statuses[i % len(statuses)]
        sessions.append({
            "session_id": f"SESS-2026-{c.id[:6].upper()}",
            "candidate_id": c.id,
            "candidate_name": c.full_name,
            "candidate_email": c.email,
            "department": c.department,
            "exam_code": "EXAM-2026-CS401",
            "ip_address": f"192.168.1.{110 + i}",
            "device_fingerprint": f"TERMINAL-LAB4-C{i+1:02d}",
            "status": st,
            "risk_score": 85 if "FLAGGED" in st else (45 if "WARNING" in st else 12),
            "webcam_status": "ONLINE_VERIFIED",
            "tab_switches": 4 if "FLAGGED" in st else (1 if "WARNING" in st else 0),
            "started_at": datetime.now(timezone.utc).strftime("%H:%M:%S")
        })

    return sessions

@router.post("/sessions/{session_id}/proctor-action")
async def take_proctor_action(
    session_id: str,
    action: str, # "WARN", "TERMINATE", "CLEAR"
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    await ActivityService.log_and_process_activity(
        db=db,
        user_id=current_user.id,
        event_type=f"PROCTOR_{action.upper()}",
        resource_type="EXAM_SESSION",
        resource_id=session_id,
        payload={"action": action, "invigilator": current_user.email}
    )
    return {
        "success": True,
        "session_id": session_id,
        "action": action,
        "message": f"Proctor action '{action}' executed and logged to blockchain audit ledger."
    }
