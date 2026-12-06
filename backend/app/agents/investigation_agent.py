import json
import logging
from typing import Dict, Any, List, Optional
import httpx
from app.agents.base_agent import BaseAgent
from app.core.config import settings

logger = logging.getLogger(__name__)


class InvestigationAgent(BaseAgent):
    """
    Agent 5: Investigation Agent
    Correlates chronological security events, formulates root-cause hypotheses,
    compiles explainable evidence packages, and generates specific containment recommendations.
    Supports optional LLM-powered forensic synthesis (Gemini / OpenAI-compatible) with
    automatic deterministic fallback when no API key is configured.
    """

    def __init__(self):
        super().__init__("InvestigationAgent")

    def _build_deterministic_investigation(
        self,
        event: Dict[str, Any],
        recent_events: List[Dict[str, Any]],
        risk_data: Dict[str, Any],
        anomaly_data: Dict[str, Any],
        monitoring_flags: List[str],
    ) -> Dict[str, Any]:
        overall_score = risk_data.get("overall_risk_score", 0.0)
        risk_tier = risk_data.get("risk_tier", "LOW")
        threat_category = risk_data.get("threat_category", "Routine Activity")
        risk_factors = risk_data.get("risk_factors", [])

        evidence_lines = [
            f"1. Trigger Event: {event.get('event_type')} at {event.get('timestamp')}",
            f"2. Network Origin: IP {event.get('ip_address')} ({event.get('location', 'Unknown Location')})",
        ]

        if monitoring_flags:
            evidence_lines.append(f"3. Policy Violations: {', '.join(monitoring_flags)}")

        contribs = anomaly_data.get("feature_contributions", {})
        if contribs:
            top_factors = [
                f"{k} ({v}%)"
                for k, v in sorted(contribs.items(), key=lambda x: x[1], reverse=True)[:3]
            ]
            evidence_lines.append(f"4. Isolation Forest Key Deviations: {', '.join(top_factors)}")

        if len(recent_events) > 1:
            evidence_lines.append(
                f"5. Sequence Velocity: {len(recent_events)} correlated operations detected within active observation window."
            )

        evidence_summary = "\n".join(evidence_lines)

        if "Exfiltration" in threat_category or "Bulk" in str(risk_factors):
            root_cause = (
                f"Observed pattern indicates potential unauthorized bulk data retrieval of examination assets "
                f"from an abnormal network context (IP: {event.get('ip_address')}). "
                f"Could represent compromised staff credentials or intentional insider policy violation."
            )
            suggested_action = (
                "1. Temporarily restrict question-paper download permissions for this user account.\n"
                "2. Verify integrity of question paper hash on the Blockchain Audit Ledger.\n"
                "3. Contact user via out-of-band channel to verify session legitimacy.\n"
                "4. Review session screen recordings or exam server access logs."
            )
        elif "Privilege" in threat_category:
            root_cause = (
                "Elevated administrative actions attempted outside normal operational schedule. "
                "High potential for privilege abuse or session hijacking."
            )
            suggested_action = (
                "1. Require Step-up MFA verification for this administrative session.\n"
                "2. Rollback recent permission modifications if unauthorized.\n"
                "3. Review audit ledger for unauthorized user role modifications."
            )
        elif overall_score >= 60.0:
            root_cause = (
                f"Multiple anomalous behavioral indicators detected concurrently (risk score: {overall_score}/100). "
                f"Unusual temporal and device signature deviates significantly from user's historical baseline."
            )
            suggested_action = (
                "1. Escalate to Tier-2 Security Analyst for interactive triage.\n"
                "2. Monitor candidate or staff session in real time via SOC telemetry stream.\n"
                "3. Inspect blockchain audit trail for cryptographic consistency."
            )
        else:
            root_cause = "Activity matches routine parameters with negligible risk indicators."
            suggested_action = "No intervention required. Retain in standard audit log stream."

        return {
            "evidence_summary": evidence_summary,
            "root_cause_hypothesis": root_cause,
            "suggested_action": suggested_action,
            "confidence": 0.92,
            "analysis_engine": "DeterministicForensicEngine-v1",
            "threat_category": threat_category,
            "risk_tier": risk_tier,
            "overall_score": overall_score,
        }

    async def _synthesize_with_llm(self, payload: Dict[str, Any]) -> Optional[Dict[str, str]]:
        """
        Calls Gemini or OpenAI-compatible API when an API key is configured.
        Returns parsed JSON fields or None on unavailability/failure.
        """
        provider = (settings.LLM_PROVIDER or "deterministic").lower()
        if provider == "deterministic":
            return None

        system_prompt = (
            "You are a senior SOC Incident Investigator for ExamSentinel AI (examination cybersecurity). "
            "Given telemetry, Isolation Forest feature contributions, and correlated events, return strictly valid JSON "
            'with keys: "root_cause_hypothesis" (string), "evidence_summary" (string, numbered points), '
            'and "suggested_action" (string, numbered containment steps).'
        )
        user_prompt = f"Analyze this security event context and synthesize an investigation dossier:\n{json.dumps(payload, default=str)}"

        try:
            async with httpx.AsyncClient(timeout=12.0) as client:
                if provider == "gemini" and settings.GEMINI_API_KEY:
                    model = settings.LLM_MODEL or "gemini-2.5-flash"
                    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
                    resp = await client.post(
                        url,
                        params={"key": settings.GEMINI_API_KEY},
                        json={
                            "contents": [{"parts": [{"text": f"{system_prompt}\n\n{user_prompt}"}]}],
                            "generationConfig": {"responseMimeType": "application/json", "temperature": 0.2},
                        },
                    )
                    resp.raise_for_status()
                    data = resp.json()
                    text = data["candidates"][0]["content"]["parts"][0]["text"]
                    parsed = json.loads(text)
                    if all(k in parsed for k in ("root_cause_hypothesis", "evidence_summary", "suggested_action")):
                        return parsed

                elif provider == "openai" and settings.OPENAI_API_KEY:
                    url = f"{settings.OPENAI_BASE_URL.rstrip('/')}/chat/completions"
                    resp = await client.post(
                        url,
                        headers={"Authorization": f"Bearer {settings.OPENAI_API_KEY}"},
                        json={
                            "model": settings.LLM_MODEL or "gpt-4o-mini",
                            "temperature": 0.2,
                            "response_format": {"type": "json_object"},
                            "messages": [
                                {"role": "system", "content": system_prompt},
                                {"role": "user", "content": user_prompt},
                            ],
                        },
                    )
                    resp.raise_for_status()
                    text = resp.json()["choices"][0]["message"]["content"]
                    parsed = json.loads(text)
                    if all(k in parsed for k in ("root_cause_hypothesis", "evidence_summary", "suggested_action")):
                        return parsed
        except Exception as exc:
            logger.warning(f"LLM synthesis unavailable, falling back to deterministic forensic engine: {exc}")

        return None

    async def process(self, context: Dict[str, Any]) -> Dict[str, Any]:
        event = context.get("event", {})
        recent_events = context.get("recent_events", [])
        risk_data = context.get("risk_data", {})
        anomaly_data = context.get("anomaly_data", {})
        monitoring_flags = context.get("monitoring_flags", [])

        baseline = self._build_deterministic_investigation(
            event=event,
            recent_events=recent_events,
            risk_data=risk_data,
            anomaly_data=anomaly_data,
            monitoring_flags=monitoring_flags,
        )

        llm_result = await self._synthesize_with_llm({
            "event": event,
            "recent_events_count": len(recent_events),
            "monitoring_flags": monitoring_flags,
            "risk_data": risk_data,
            "anomaly_data": anomaly_data,
        })

        evidence_summary = baseline["evidence_summary"]
        root_cause = baseline["root_cause_hypothesis"]
        suggested_action = baseline["suggested_action"]
        confidence = baseline["confidence"]
        analysis_engine = baseline["analysis_engine"]

        if llm_result:
            evidence_summary = str(llm_result["evidence_summary"])
            root_cause = str(llm_result["root_cause_hypothesis"])
            suggested_action = str(llm_result["suggested_action"])
            confidence = 0.96
            analysis_engine = f"LLM-{settings.LLM_PROVIDER.upper()} ({settings.LLM_MODEL})"

        overall_score = baseline["overall_score"]
        risk_tier = baseline["risk_tier"]
        threat_category = baseline["threat_category"]
        summary = (
            f"Investigation synthesized via {analysis_engine}: Hypothesis formulated for {threat_category}. "
            f"Risk Level: {risk_tier} ({overall_score}/100)."
        )

        return {
            "agent_status": "ALERT" if overall_score >= 60.0 else "SUCCESS",
            "evidence_summary": evidence_summary,
            "root_cause_hypothesis": root_cause,
            "suggested_action": suggested_action,
            "confidence": confidence,
            "analysis_engine": analysis_engine,
            "input_summary": f"User: {event.get('user_id')}, Risk: {overall_score}, Events correlated: {len(recent_events)}",
            "output_summary": summary,
        }
