from typing import Dict, Any
from app.agents.base_agent import BaseAgent


class BehavioralAnalysisAgent(BaseAgent):
    """
    Agent 2: Behavioral Analysis Agent
    Compares real-time telemetry against historical user working habits
    (configured login windows, known IPs/devices, download ratios) and
    explicitly handles cold-start users with limited history.
    """

    def __init__(self):
        super().__init__("BehavioralAnalysisAgent")

    async def process(self, context: Dict[str, Any]) -> Dict[str, Any]:
        features = context.get("features", {})
        user_profile = context.get("user_profile")
        recent_events = context.get("recent_events", [])
        event = context.get("event", {})

        start_hour = getattr(user_profile, "typical_login_start_hour", 9) if user_profile else 9
        end_hour = getattr(user_profile, "typical_login_end_hour", 18) if user_profile else 18
        cold_start = (user_profile is None) or (len(recent_events) < 3)

        variance_score = 0.0
        reasons = []

        if features.get("is_after_hours", 0) > 0:
            variance_score += 25.0
            reasons.append(f"Operating outside registered working hours ({start_hour:02d}:00 - {end_hour:02d}:00)")

        if features.get("ip_novelty", 0) > 0:
            variance_score += 30.0 if not cold_start else 15.0
            reasons.append(f"Unfamiliar source IP ({event.get('ip_address')}) not in historical profile")

        if features.get("device_novelty", 0) > 0:
            variance_score += 35.0 if not cold_start else 15.0
            reasons.append("Unregistered hardware fingerprint / browser environment")

        dl_ratio = features.get("download_volume_ratio", 1.0)
        if dl_ratio > 3.0:
            variance_score += 40.0
            reasons.append(f"Elevated resource download volume ({dl_ratio:.1f}x higher than baseline)")

        # Avoid treating a single unusual signal for a cold-start user as a high-severity attack
        if cold_start and len(reasons) <= 1:
            variance_score = min(variance_score, 30.0)
            reasons.append("Insufficient historical baseline (cold-start dampening applied)")

        variance_score = min(100.0, variance_score)
        status = "ALERT" if variance_score >= 55.0 else ("WARNING" if variance_score >= 25.0 else "SUCCESS")
        confidence = 0.65 if cold_start else 0.90

        summary = (
            f"Behavioral deviation index: {variance_score:.1f}/100 "
            f"({'cold-start' if cold_start else 'baseline-calibrated'}). "
            f"Factors: {'; '.join(reasons) if reasons else 'Normal routine behavior'}."
        )

        return {
            "agent_status": status,
            "behavioral_variance_score": variance_score,
            "behavioral_reasons": reasons,
            "cold_start": cold_start,
            "confidence": confidence,
            "input_summary": f"after_hours={features.get('is_after_hours')}, dl_ratio={dl_ratio:.1f}, history={len(recent_events)}",
            "output_summary": summary,
        }
