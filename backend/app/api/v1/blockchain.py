from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models import User
from app.api.v1.auth import get_current_user, require_roles
from app.schemas.blockchain import (
    BlockchainRecordOut,
    BlockchainVerificationRequest,
    BlockchainVerificationResponse,
    MerkleBatchOut,
    MerkleProofResponse,
)
from app.services.blockchain_service import BlockchainService

router = APIRouter(prefix="/blockchain", tags=["Blockchain Audit Ledger"])

LEDGER_READERS = (
    "Super Admin",
    "Security Analyst",
    "Exam Admin",
    "Question Paper Manager",
    "Invigilator",
)
LEDGER_OPERATORS = ("Super Admin", "Security Analyst", "Exam Admin")


@router.get("/records", response_model=List[BlockchainRecordOut])
def get_anchored_blockchain_records(
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*LEDGER_READERS)),
):
    return BlockchainService.get_blockchain_records(db, limit=limit)


@router.post("/verify", response_model=BlockchainVerificationResponse)
def verify_event_cryptographic_integrity(
    req: BlockchainVerificationRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return BlockchainService.verify_event_hash(
        db=db,
        event_uuid=req.event_uuid,
        custom_claimed_hash=req.claimed_hash,
    )


@router.post("/tamper-demo/{event_uuid}")
def demonstrate_database_tampering(
    event_uuid: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*LEDGER_OPERATORS)),
):
    try:
        return BlockchainService.simulate_database_tamper(db, event_uuid)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.post("/merkle/anchor-batch", response_model=MerkleBatchOut)
def anchor_merkle_batch(
    limit: int = 25,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*LEDGER_OPERATORS)),
):
    try:
        return BlockchainService.anchor_merkle_batch(db, limit=limit)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/merkle/batches", response_model=List[MerkleBatchOut])
def list_merkle_batches(
    limit: int = 20,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*LEDGER_READERS)),
):
    return BlockchainService.list_merkle_batches(db, limit=limit)


@router.get("/merkle/proof/{event_uuid}", response_model=MerkleProofResponse)
def get_merkle_inclusion_proof(
    event_uuid: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*LEDGER_READERS)),
):
    try:
        return BlockchainService.get_merkle_proof_for_event(db, event_uuid)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
