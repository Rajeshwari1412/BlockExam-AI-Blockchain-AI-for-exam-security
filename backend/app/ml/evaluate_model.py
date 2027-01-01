from datetime import datetime, timezone
from typing import Any, Dict, List, Tuple

import numpy as np
from sklearn.metrics import confusion_matrix, f1_score, precision_score, recall_score, roc_auc_score

from app.ml.feature_extractor import FeatureExtractor
from app.ml.isolation_forest_detector import IsolationForestDetector


def generate_independent_eval_dataset(
    n_normal: int = 400,
    n_anomaly: int = 100,
    seed: int = 2027,
) -> Tuple[List[Dict[str, float]], List[int]]:
    """
    Creates an independent labelled SYNTHETIC evaluation dataset using a distinct
    RNG seed from training so offline evaluation does not reuse training samples.
    Labels: 0 = normal exam activity, 1 = simulated insider-threat anomaly.
    """
    rng = np.random.default_rng(seed)
    samples: List[Dict[str, float]] = []
    labels: List[int] = []

    for _ in range(n_normal):
        samples.append({
            "hour_of_day": float(np.clip(rng.normal(13.2, 2.3), 8, 18)),
            "is_after_hours": 0.0,
            "ip_novelty": float(rng.choice([0.0, 1.0], p=[0.96, 0.04])),
            "device_novelty": float(rng.choice([0.0, 1.0], p=[0.97, 0.03])),
            "event_velocity_5m": float(np.clip(rng.poisson(2.0), 0, 7)),
            "failed_login_burst": float(rng.choice([0.0, 1.0], p=[0.95, 0.05])),
            "qp_access_velocity_1h": float(rng.choice([0.0, 1.0, 2.0], p=[0.84, 0.13, 0.03])),
            "download_volume_ratio": float(np.clip(rng.normal(1.0, 0.28), 0.5, 1.9)),
            "privilege_weight": float(rng.choice([1.0, 2.0, 3.0, 5.0], p=[0.68, 0.16, 0.12, 0.04])),
            "session_duration_ratio": float(np.clip(rng.normal(1.0, 0.2), 0.6, 1.7)),
        })
        labels.append(0)

    for _ in range(n_anomaly):
        samples.append({
            "hour_of_day": float(rng.choice([1, 2, 3, 22, 23])),
            "is_after_hours": 1.0,
            "ip_novelty": float(rng.choice([0.0, 1.0], p=[0.15, 0.85])),
            "device_novelty": float(rng.choice([0.0, 1.0], p=[0.2, 0.8])),
            "event_velocity_5m": float(rng.integers(8, 22)),
            "failed_login_burst": float(rng.integers(2, 9)),
            "qp_access_velocity_1h": float(rng.integers(5, 16)),
            "download_volume_ratio": float(rng.uniform(5.0, 20.0)),
            "privilege_weight": float(rng.choice([7.0, 8.5, 9.0, 9.5])),
            "session_duration_ratio": float(rng.uniform(2.5, 5.0)),
        })
        labels.append(1)

    return samples, labels


def evaluate_detector(detector: IsolationForestDetector) -> Dict[str, Any]:
    """Evaluates the IsolationForestDetector on the independent synthetic test set."""
    samples, y_true = generate_independent_eval_dataset()
    y_pred: List[int] = []
    y_scores: List[float] = []

    for feat in samples:
        is_anom, _raw, norm_score, _contribs = detector.predict_anomaly(feat)
        y_pred.append(1 if is_anom else 0)
        y_scores.append(norm_score)

    tn, fp, fn, tp = confusion_matrix(y_true, y_pred, labels=[0, 1]).ravel()
    return {
        "dataset_type": "independent_synthetic_labelled",
        "disclaimer": (
            "Metrics reflect performance on a synthetic held-out dataset (seed=2027), "
            "not real production university exam logs. Decision scores are outlier scores, not attack probabilities."
        ),
        "evaluated_at": datetime.now(timezone.utc).isoformat(),
        "total_samples": len(y_true),
        "normal_samples": int(y_true.count(0)),
        "anomaly_samples": int(y_true.count(1)),
        "precision": round(float(precision_score(y_true, y_pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_true, y_pred, zero_division=0)), 4),
        "f1_score": round(float(f1_score(y_true, y_pred, zero_division=0)), 4),
        "roc_auc": round(float(roc_auc_score(y_true, y_scores)), 4),
        "confusion_matrix": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
        "features": list(FeatureExtractor.FEATURE_NAMES),
    }
