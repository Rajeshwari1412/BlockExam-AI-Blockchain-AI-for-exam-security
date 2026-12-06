from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.schemas.blockchain import (
    BlockchainRecordOut,
    BlockchainVerificationRequest,
    BlockchainVerificationResponse,
    MerkleBatchOut,
    MerkleProofResponse,
)
from app.services.blockchain_service import BlockchainService

router = APIRouter(prefix="/blockchain", tags=["Blockchain Audit Ledger"])

@router.get("/records", response_model=List[BlockchainRecordOut])
def get_anchored_blockchain_records(limit: int = 50, db: Session = Depends(get_db)):
    return BlockchainService.get_blockchain_records(db, limit=limit)

@router.post("/verify", response_model=BlockchainVerificationResponse)
def verify_event_cryptographic_integrity(
    req: BlockchainVerificationRequest,
    db: Session = Depends(get_db)
):
    return BlockchainService.verify_event_hash(
        db=db,
        event_uuid=req.event_uuid,
        custom_claimed_hash=req.claimed_hash
    )

@router.post("/tamper-demo/{event_uuid}")
def demonstrate_database_tampering(event_uuid: str, db: Session = Depends(get_db)):
    """
    Demonstration tool: Deliberately alters PostgreSQL/SQLite row payload to prove
    that the Blockchain Audit Ledger immediately catches unauthorized tampering.
    """
    try:
        return BlockchainService.simulate_database_tamper(db, event_uuid)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.post("/merkle/anchor-batch", response_model=MerkleBatchOut)
def anchor_merkle_batch(limit: int = 25, db: Session = Depends(get_db)):
    """
    Constructs a SHA-256 Merkle Tree over recent blockchain audit records and
    anchors the single Merkle Root onto the ledger for gas-efficient batch verification.
    """
    try:
        return BlockchainService.anchor_merkle_batch(db, limit=limit)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/merkle/batches", response_model=List[MerkleBatchOut])
def list_merkle_batches(limit: int = 20, db: Session = Depends(get_db)):
    return BlockchainService.list_merkle_batches(db, limit=limit)


@router.get("/merkle/proof/{event_uuid}", response_model=MerkleProofResponse)
def get_merkle_inclusion_proof(event_uuid: str, db: Session = Depends(get_db)):
    """
    Generates and verifies a cryptographic Merkle inclusion proof path for an event UUID.
    """
    try:
        return BlockchainService.get_merkle_proof_for_event(db, event_uuid)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
