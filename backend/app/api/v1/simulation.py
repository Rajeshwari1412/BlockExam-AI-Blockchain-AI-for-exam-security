from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models import User
from app.api.v1.auth import get_current_user, require_roles
from app.services.simulator_service import SimulatorService

router = APIRouter(prefix="/simulation", tags=["Threat Simulator"])

SIM_OPERATORS = ("Super Admin", "Security Analyst", "Exam Admin")


@router.get("/scenarios")
def get_scenario_catalog(current_user: User = Depends(get_current_user)):
    return SimulatorService.SCENARIO_STEPS


@router.post("/seed")
def seed_dataset(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*SIM_OPERATORS)),
):
    return SimulatorService.seed_synthetic_dataset(db)


@router.post("/step/{step_number}")
async def execute_scenario_step(
    step_number: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*SIM_OPERATORS)),
):
    try:
        return await SimulatorService.run_scenario_step(db, step_number=step_number)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/run-all")
async def run_full_threat_scenario(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(*SIM_OPERATORS)),
):
    results = []
    for step in range(1, len(SimulatorService.SCENARIO_STEPS) + 1):
        step_res = await SimulatorService.run_scenario_step(db, step_number=step)
        results.append(step_res)
    return {
        "success": True,
        "total_steps_executed": len(results),
        "scenario_results": results,
    }
