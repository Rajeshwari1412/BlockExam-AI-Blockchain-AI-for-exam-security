from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func, desc

from app.core.database import get_db
from app.api.v1.auth import get_current_user
from app.blockchain.web3_client import blockchain_client
from app.models import (
    User,
    Examination,
    ActivityEvent,
    SecurityIncident,
    SecurityAlert,
    BlockchainRecord,
    AnomalyResult,
    RiskScore,
)

router = APIRouter(prefix="/dashboard", tags=["SOC Dashboard Telemetry"])


@router.get("/metrics")
def get_soc_dashboard_metrics(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    total_users = db.query(User).count()
    active_exams = db.query(Examination).filter(Examination.status.in_(["SCHEDULED", "ONGOING"])).count()
    total_events = db.query(ActivityEvent).count()
    active_incidents = db.query(SecurityIncident).filter(
        SecurityIncident.status.in_(["OPEN", "UNDER_INVESTIGATION"])
    ).count()

    high_risk_users = db.query(User).filter(User.risk_tier.in_(["HIGH", "CRITICAL"])).count()
    active_alerts = db.query(SecurityAlert).filter(SecurityAlert.is_acknowledged == False).count()
    blockchain_anchors = db.query(BlockchainRecord).count()

    risk_dist = {
        "LOW": db.query(User).filter(User.risk_tier == "LOW").count(),
        "MEDIUM": db.query(User).filter(User.risk_tier == "MEDIUM").count(),
        "HIGH": db.query(User).filter(User.risk_tier == "HIGH").count(),
        "CRITICAL": db.query(User).filter(User.risk_tier == "CRITICAL").count(),
    }

    recent_anomalies = (
        db.query(AnomalyResult)
        .order_by(desc(AnomalyResult.created_at))
        .limit(12)
        .all()
    )
    anomaly_trend = [
        {
            "id": a.id,
            "score": round(a.normalized_anomaly_score, 1),
            "is_anomaly": a.is_anomaly,
            "time": a.created_at.strftime("%H:%M:%S"),
        }
        for a in reversed(recent_anomalies)
    ]

    # Real database aggregation across RiskScore components (replaces hardcoded numbers)
    avg_row = db.query(
        func.avg(RiskScore.exfiltration_score),
        func.avg(RiskScore.privilege_score),
        func.avg(RiskScore.temporal_score),
        func.avg(RiskScore.behavioral_score),
        func.avg(RiskScore.velocity_score),
        func.avg(RiskScore.overall_risk_score),
    ).first()

    def _safe_avg(val) -> float:
        return round(float(val), 1) if val is not None else 0.0

    radar_data = [
        {"dimension": "Exfiltration", "value": _safe_avg(avg_row[0]), "benchmark": 20},
        {"dimension": "Privilege Abuse", "value": _safe_avg(avg_row[1]), "benchmark": 18},
        {"dimension": "Temporal Off-Hours", "value": _safe_avg(avg_row[2]), "benchmark": 15},
        {"dimension": "Behavioral Deviation", "value": _safe_avg(avg_row[3]), "benchmark": 15},
        {"dimension": "Velocity Spike", "value": _safe_avg(avg_row[4]), "benchmark": 22},
        {"dimension": "Overall Risk", "value": _safe_avg(avg_row[5]), "benchmark": 20},
    ]

    # Honest ledger status check
    rpc_connected = bool(getattr(blockchain_client, "is_connected", False))
    blockchain_status = "CONNECTED_RPC" if rpc_connected else "MOCK_LEDGER_FALLBACK"

    return {
        "summary": {
            "total_users": total_users,
            "active_exams": active_exams,
            "total_events": total_events,
            "active_incidents": active_incidents,
            "high_risk_users": high_risk_users,
            "active_alerts": active_alerts,
            "blockchain_anchors": blockchain_anchors,
            "blockchain_status": blockchain_status,
        },
        "risk_distribution": risk_dist,
        "anomaly_trend": anomaly_trend,
        "radar_data": radar_data,
    }
