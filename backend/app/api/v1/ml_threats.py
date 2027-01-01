from typing import Dict
import time
from fastapi import APIRouter, Depends

from app.api.v1.auth import require_roles
from app.models import User
from app.ml.isolation_forest_detector import detector
from app.ml.evaluate_model import evaluate_detector
from app.ml.model_registry import load_model_metadata, save_model_metadata
from app.ml.risk_scorer import RiskScorer
from app.core.config import settings

router = APIRouter(prefix="/ml", tags=["ML Threat Detection"])

ML_READERS = ("Super Admin", "Security Analyst", "Exam Admin")
ML_OPERATORS = ("Super Admin", "Security Analyst")


@router.get("/status")
def get_ml_status(current_user: User = Depends(require_roles(*ML_READERS))):
    meta = load_model_metadata() or {}
    return {
        "model_type": "Isolation Forest (Scikit-Learn)",
        "model_version": meta.get("model_version", "v1.0.0"),
        "estimators": 150,
        "contamination": settings.ISOLATION_FOREST_CONTAMINATION,
        "features_tracked": 10,
        "status": "ACTIVE_ONLINE",
        "baseline_features": list(detector.baseline_means.keys()),
        "trained_at": meta.get("trained_at"),
        "evaluation": meta.get("evaluation"),
    }


@router.get("/evaluation")
def get_ml_evaluation(current_user: User = Depends(require_roles(*ML_READERS))):
    """Runs or returns evaluation metrics on the independent synthetic labelled dataset."""
    report = evaluate_detector(detector)
    meta = load_model_metadata() or {}
    save_model_metadata(
        version=meta.get("model_version", "v1.0.0"),
        estimators=150,
        contamination=settings.ISOLATION_FOREST_CONTAMINATION,
        features_tracked=10,
        evaluation=report,
    )
    return report


@router.post("/retrain")
def trigger_retrain(current_user: User = Depends(require_roles(*ML_OPERATORS))):
    detector.train_baseline(num_samples=5000)
    report = evaluate_detector(detector)
    version = f"v1.{int(time.time())}"
    save_model_metadata(
        version=version,
        estimators=150,
        contamination=settings.ISOLATION_FOREST_CONTAMINATION,
        features_tracked=10,
        evaluation=report,
    )
    return {
        "success": True,
        "model_version": version,
        "evaluation": report,
        "message": "Isolation Forest re-trained on 5,000 synthetic baseline vectors and evaluated on an independent held-out set.",
    }


@router.post("/predict")
def predict_threat_risk(
    features: Dict[str, float],
    current_user: User = Depends(require_roles(*ML_READERS)),
):
    started = time.perf_counter()
    is_anomaly, raw, norm, contribs = detector.predict_anomaly(features)
    duration_ms = round((time.perf_counter() - started) * 1000, 2)
    risk_data = RiskScorer.calculate_composite_risk(
        ml_anomaly_score=norm,
        features=features,
        event_type="GENERIC_EVAL",
    )
    meta = load_model_metadata() or {}
    return {
        "is_anomaly": is_anomaly,
        "raw_isolation_score": raw,
        "normalized_score": norm,
        "score_interpretation": "Outlier decision score (not calibrated attack probability).",
        "model_version": meta.get("model_version", "v1.0.0"),
        "execution_duration_ms": duration_ms,
        "feature_contributions": contribs,
        "composite_risk": risk_data,
    }
