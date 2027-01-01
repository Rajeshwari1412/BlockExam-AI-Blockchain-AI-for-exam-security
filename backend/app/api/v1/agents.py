from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import desc
from app.core.database import get_db
from app.models import AgentRun, User
from app.schemas.blockchain import AgentRunOut
from app.api.v1.auth import get_current_user, require_roles

router = APIRouter(prefix="/agents", tags=["Agentic AI Framework"])

AGENTS_METADATA = [
    {
        "id": "ActivityMonitoringAgent",
        "name": "Activity Monitoring Agent",
        "role": "Stream Ingestion & Rule Verification",
        "description": "Monitors raw activity stream, ingests telemetry, validates working-hour boundaries, and flags device/IP changes.",
        "status": "OPERATIONAL",
        "model": "Deterministic Rule Engine + Real-time Ingestion",
    },
    {
        "id": "BehavioralAnalysisAgent",
        "name": "Behavioral Analysis Agent",
        "role": "Historical Baseline Comparison",
        "description": "Compares user activity against historical login hours, known IPs/devices, and download baselines with cold-start handling.",
        "status": "OPERATIONAL",
        "model": "Statistical Profiling Engine",
    },
    {
        "id": "AnomalyDetectionAgent",
        "name": "Anomaly Detection Agent",
        "role": "Unsupervised ML Outlier Inference",
        "description": "Applies Scikit-learn Isolation Forest across 10 behavioral features, returning an outlier decision score (not attack probability) and baseline-variance feature attribution.",
        "status": "OPERATIONAL",
        "model": "Isolation Forest (150 Trees)",
    },
    {
        "id": "ThreatAssessmentAgent",
        "name": "Threat Assessment Agent",
        "role": "Composite Threat Scoring & MITRE Mapping",
        "description": "Fuses ML scores and behavioral indicators into an explainable 0-100 risk score and maps activity to MITRE ATT&CK insider tactics.",
        "status": "OPERATIONAL",
        "model": "Multi-Factor Weighted Risk Engine",
    },
    {
        "id": "InvestigationAgent",
        "name": "Investigation Agent",
        "role": "Evidence Synthesis & Root-Cause Hypotheses",
        "description": "Correlates chronological events, synthesizes narrative evidence, and builds containment suggestions (LLM optional with deterministic fallback).",
        "status": "OPERATIONAL",
        "model": "LLM / Deterministic Reasoning Engine",
    },
    {
        "id": "AlertResponseAgent",
        "name": "Alert & Response Agent",
        "role": "WebSocket Dispatch & Incident Lifecycle",
        "description": "Broadcasts real-time security alerts to SOC, manages incident lifecycle, and groups correlated events.",
        "status": "OPERATIONAL",
        "model": "Dynamic Event Correlator",
    },
    {
        "id": "BlockchainAuditAgent",
        "name": "Blockchain Audit Agent",
        "role": "Cryptographic Anchoring & Verification",
        "description": "Computes canonical SHA-256 hashes of critical security events and anchors audit records onto the smart contract ledger (or mock fallback in dev mode).",
        "status": "OPERATIONAL",
        "model": "EVM Smart Contract / SHA-256 Ledger",
    },
]


@router.get("/status")
def get_agents_status(current_user: User = Depends(get_current_user)):
    return AGENTS_METADATA


@router.get("/runs", response_model=List[AgentRunOut])
def get_recent_agent_runs(
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Super Admin", "Security Analyst", "Exam Admin", "Question Paper Manager")),
):
    return db.query(AgentRun).order_by(desc(AgentRun.created_at)).limit(limit).all()
