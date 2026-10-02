from typing import Dict, Any, List, Optional
from sqlalchemy.orm import Session
from sqlalchemy import desc
from app.models import BlockchainRecord, ActivityEvent
from app.blockchain.web3_client import blockchain_client
import logging

logger = logging.getLogger(__name__)

class BlockchainService:
    @staticmethod
    def get_blockchain_records(db: Session, limit: int = 50) -> List[Dict[str, Any]]:
        records = db.query(BlockchainRecord).order_by(desc(BlockchainRecord.anchored_at)).limit(limit).all()
        return [
            {
                "id": r.id,
                "event_uuid": r.event_uuid,
                "event_type": r.event_type,
                "user_id": r.user_id,
                "payload_hash": r.payload_hash,
                "block_number": r.block_number,
                "transaction_hash": r.transaction_hash,
                "contract_address": r.contract_address,
                "verification_status": r.verification_status,
                "anchored_at": r.anchored_at
            }
            for r in records
        ]

    @staticmethod
    def verify_event_hash(
        db: Session,
        event_uuid: str,
        custom_claimed_hash: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Verifies event hash against the blockchain ledger.
        Demonstrates: PostgreSQL Event -> SHA-256 Hash -> Blockchain -> Cryptographic Verification.
        """
        record = db.query(BlockchainRecord).filter(BlockchainRecord.event_uuid == event_uuid).first()
        if not record:
            return {
                "event_uuid": event_uuid,
                "is_valid": False,
                "status": "NOT_ANCHORED",
                "ledger_hash": "",
                "current_computed_hash": "",
                "block_number": 0,
                "transaction_hash": "",
                "anchored_at": None,
                "discrepancy_details": "Event has not been anchored to the blockchain audit ledger."
            }

        act = db.query(ActivityEvent).filter(ActivityEvent.event_uuid == event_uuid).first()
        
        # Calculate current hash from actual active database record
        if custom_claimed_hash:
            current_hash = custom_claimed_hash
        elif act:
            current_hash = blockchain_client.compute_event_hash({
                "event_uuid": act.event_uuid,
                "event_type": act.event_type,
                "user_id": act.user_id,
                "resource_id": act.resource_id,
                "timestamp": act.timestamp.isoformat(),
                "ip_address": act.ip_address,
                "payload_json": act.payload_json
            })
        else:
            current_hash = record.payload_hash

        verification_result = blockchain_client.verify_event_integrity(
            event_uuid=event_uuid,
            current_computed_hash=current_hash,
            anchored_hash=record.payload_hash
        )

        return {
            **verification_result,
            "block_number": record.block_number,
            "transaction_hash": record.transaction_hash,
            "anchored_at": record.anchored_at
        }

    @staticmethod
    def simulate_database_tamper(db: Session, event_uuid: str) -> Dict[str, Any]:
        """
        Intentionally alters database row payload to demonstrate how Blockchain Audit Ledger
        immediately detects insider database tampering.
        """
        act = db.query(ActivityEvent).filter(ActivityEvent.event_uuid == event_uuid).first()
        if not act:
            raise ValueError(f"Event {event_uuid} not found")

        original_hash = act.sha256_hash
        # Mutate payload in PostgreSQL/SQLite
        act.payload_json = '{"tampered_by": "Rogue Database Admin", "action": "ERASE_AUDIT_LOG_ATTEMPT", "modified_status": "NORMAL_BYPASS"}'
        act.ip_address = "10.0.0.99"
        db.commit()

        # Re-verify against immutable blockchain ledger
        result = BlockchainService.verify_event_hash(db, event_uuid)
        return {
            "tamper_simulation_success": True,
            "event_uuid": event_uuid,
            "original_sha256_hash": original_hash,
            "verification_result": result
        }
