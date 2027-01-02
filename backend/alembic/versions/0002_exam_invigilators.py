"""add exam_invigilators assignment table

Revision ID: 0002_exam_invigilators
Revises: 0001_baseline_schema
Create Date: 2027-01-02 16:50:00
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0002_exam_invigilators"
down_revision: Union[str, None] = "0001_baseline_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "exam_invigilators" not in inspector.get_table_names():
        op.create_table(
            "exam_invigilators",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column("exam_id", sa.String(length=36), sa.ForeignKey("examinations.id", ondelete="CASCADE"), nullable=False),
            sa.Column("user_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("room_label", sa.String(length=60), nullable=True),
            sa.Column("assigned_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_exam_invigilators_exam_id", "exam_invigilators", ["exam_id"])
        op.create_index("ix_exam_invigilators_user_id", "exam_invigilators", ["user_id"])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "exam_invigilators" in inspector.get_table_names():
        op.drop_table("exam_invigilators")
