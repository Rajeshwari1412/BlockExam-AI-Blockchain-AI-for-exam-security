import json
import os
from datetime import datetime, timezone
from typing import Any, Dict, Optional

REGISTRY_DIR = os.path.join(os.path.dirname(__file__), "artifacts")
METADATA_PATH = os.path.join(REGISTRY_DIR, "model_metadata.json")


def save_model_metadata(
    version: str,
    estimators: int,
    contamination: float,
    features_tracked: int,
    evaluation: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    os.makedirs(REGISTRY_DIR, exist_ok=True)
    existing = load_model_metadata() or {}
    metadata = {
        "model_version": version,
        "model_type": "Isolation Forest (Scikit-Learn)",
        "estimators": estimators,
        "contamination": contamination,
        "features_tracked": features_tracked,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "training_data_note": "Synthetic normal exam baseline vectors (initial academic development dataset).",
        "evaluation": evaluation if evaluation is not None else existing.get("evaluation"),
    }
    with open(METADATA_PATH, "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2)
    return metadata


def load_model_metadata() -> Optional[Dict[str, Any]]:
    if not os.path.exists(METADATA_PATH):
        return None
    try:
        with open(METADATA_PATH, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return None
