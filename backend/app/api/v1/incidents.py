from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.core.database import get_db
from app.schemas.incident import SecurityIncidentOut, IncidentActionRequest, SecurityAlertOut
from app.services.incident_service import IncidentService
from app.api.v1.auth import require_roles
from app.models import User, SecurityAlert, SecurityIncident, IncidentEvent, ActivityEvent
from app.agents.investigation_agent import InvestigationAgent

router = APIRouter(prefix="/incidents", tags=["Incident Management"])

INCIDENT_READERS = ("Super Admin", "Security Analyst", "Exam Admin")
INCIDENT_RESPONDERS = ("Super Admin", "Security Analyst")


@router.get("/", response_model=List[SecurityIncidentOut])
def list_incidents(
    status: Optional[str] = None,
    severity: Optional[str] = None,
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*INCIDENT_READERS)),
):
    return IncidentService.get_incidents(db, status=status, severity=severity, limit=limit)


@router.get("/alerts", response_model=List[SecurityAlertOut])
def list_alerts(
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*INCIDENT_READERS)),
):
    alerts = db.query(SecurityAlert).order_by(desc(SecurityAlert.triggered_at)).limit(limit).all()
    out = []
    for a in alerts:
        user = db.query(User).filter(User.id == a.user_id).first()
        out.append(SecurityAlertOut(
            id=a.id,
            alert_code=a.alert_code,
            incident_id=a.incident_id,
            user_id=a.user_id,
            title=a.title,
            message=a.message,
            severity=a.severity,
            status=a.status,
            is_acknowledged=a.is_acknowledged,
            triggered_at=a.triggered_at,
            user_name=user.full_name if user else "Unknown",
        ))
    return out


@router.get("/{incident_id}")
def get_incident_detail(
    incident_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*INCIDENT_READERS)),
):
    inc = IncidentService.get_incident_detail(db, incident_id)
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found")
    return inc


@router.post("/{incident_id}/action")
def take_analyst_action(
    incident_id: str,
    action_req: IncidentActionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*INCIDENT_RESPONDERS)),
):
    try:
        return IncidentService.execute_analyst_action(
            db=db,
            incident_id=incident_id,
            analyst_id=current_user.id,
            status=action_req.status,
            analyst_notes=action_req.analyst_notes,
            quarantine_user=action_req.quarantine_user or False,
            lock_question_paper=action_req.lock_question_paper or False,
        )
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.post("/{incident_id}/ai-analyze")
async def ai_reanalyze_incident(
    incident_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*INCIDENT_RESPONDERS)),
):
    inc = db.query(SecurityIncident).filter(SecurityIncident.id == incident_id).first()
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found")

    inc_events = (
        db.query(IncidentEvent)
        .filter(IncidentEvent.incident_id == inc.id)
        .order_by(IncidentEvent.sequence_order.asc())
        .all()
    )
    timeline_events = []
    for ie in inc_events:
        act = db.query(ActivityEvent).filter(ActivityEvent.id == ie.event_id).first()
        if act:
            timeline_events.append({
                "event_uuid": act.event_uuid,
                "event_type": act.event_type,
                "user_id": act.user_id,
                "ip_address": act.ip_address,
                "location": act.location,
                "timestamp": act.timestamp.isoformat() if act.timestamp else "",
                "severity": act.severity,
            })

    latest_event = timeline_events[-1] if timeline_events else {
        "event_uuid": inc.incident_code,
        "event_type": inc.threat_category,
        "user_id": inc.user_id,
        "ip_address": "127.0.0.1",
        "location": "Unknown",
        "timestamp": inc.created_at.isoformat() if inc.created_at else "",
    }

    agent = InvestigationAgent()
    result = await agent.execute({
        "event": latest_event,
        "recent_events": timeline_events,
        "risk_data": {
            "overall_risk_score": inc.risk_score,
            "risk_tier": inc.severity,
            "threat_category": inc.threat_category,
            "risk_factors": [inc.title],
        },
        "anomaly_data": {},
        "monitoring_flags": [e["event_type"] for e in timeline_events[-3:]],
    })

    inc.root_cause_hypothesis = result["root_cause_hypothesis"]
    inc.evidence_summary = result["evidence_summary"]
    inc.suggested_action = result["suggested_action"]
    db.commit()
    db.refresh(inc)

    return {
        "success": True,
        "incident_id": inc.id,
        "analysis_engine": result.get("analysis_engine", "DeterministicForensicEngine-v1"),
        "confidence": result.get("confidence", 0.92),
        "root_cause_hypothesis": inc.root_cause_hypothesis,
        "evidence_summary": inc.evidence_summary,
        "suggested_action": inc.suggested_action,
    }
