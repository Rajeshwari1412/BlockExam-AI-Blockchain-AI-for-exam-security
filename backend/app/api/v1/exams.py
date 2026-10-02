from typing import List, Any
import uuid
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.models import Examination, Question, QuestionPaper, Candidate, ExamSession, User
from app.schemas.exam import ExamCreate, ExamOut, QuestionCreate, QuestionPaperCreate, QuestionPaperOut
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
    """
    Secure access endpoint that automatically records activity telemetry and triggers agent audit.
    """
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

    return {
        "success": True,
        "paper_code": qp.paper_code,
        "status": qp.status,
        "watermark": qp.watermark_tag,
        "message": f"Secure question paper {action} granted under active agent surveillance."
    }
