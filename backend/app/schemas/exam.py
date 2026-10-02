from typing import Optional, List, Dict, Any
from datetime import datetime
from pydantic import BaseModel

class ExamBase(BaseModel):
    exam_code: str
    title: str
    subject: str
    start_time: datetime
    end_time: datetime
    duration_minutes: int = 180
    total_marks: int = 100
    passing_marks: int = 40
    status: str = "SCHEDULED"

class ExamCreate(ExamBase):
    pass

class ExamOut(ExamBase):
    id: str
    created_by_id: Optional[str]
    created_at: datetime
    question_count: Optional[int] = 0
    candidate_count: Optional[int] = 0

    class Config:
        from_attributes = True

class QuestionCreate(BaseModel):
    exam_id: str
    question_text: str
    question_type: str = "MCQ"
    options_json: str = "[]"
    correct_answer: Optional[str] = None
    marks: int = 5
    difficulty: str = "MEDIUM"

class QuestionPaperCreate(BaseModel):
    exam_id: str
    paper_code: str
    watermark_tag: str
    max_allowed_downloads: int = 3
    file_uri: Optional[str] = ""

class QuestionPaperOut(BaseModel):
    id: str
    exam_id: str
    paper_code: str
    encryption_hash: str
    watermark_tag: str
    download_count: int
    max_allowed_downloads: int
    status: str
    created_at: datetime

    class Config:
        from_attributes = True

class CandidateCreate(BaseModel):
    user_id: str
    enrollment_no: str
    exam_id: str
    seat_number: Optional[str] = ""

class ExamSessionOut(BaseModel):
    id: str
    exam_id: str
    user_id: str
    start_time: datetime
    end_time: Optional[datetime]
    ip_address: str
    status: str
    anomaly_flag: bool

    class Config:
        from_attributes = True
