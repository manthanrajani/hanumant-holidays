"""Booking slips: second mobile, train and room class, room sharing and the passenger list.

Revision ID: 0004
Revises: 0003
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("booking_slips", sa.Column("alt_mobile", sa.String(length=20), nullable=True))
    op.add_column("booking_slips", sa.Column("train_class", sa.String(length=10), nullable=True))
    op.add_column("booking_slips", sa.Column("room_type", sa.String(length=10), nullable=True))
    op.add_column("booking_slips", sa.Column("room_share_min", sa.SmallInteger(), nullable=True))
    op.add_column("booking_slips", sa.Column("room_share_max", sa.SmallInteger(), nullable=True))
    op.add_column(
        "booking_slips",
        sa.Column(
            "passengers",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
    )
    op.create_check_constraint(
        op.f("ck_booking_slips_room_share"),
        "booking_slips",
        "room_share_min IS NULL OR room_share_max IS NULL OR room_share_min <= room_share_max",
    )


def downgrade() -> None:
    op.drop_constraint(op.f("ck_booking_slips_room_share"), "booking_slips", type_="check")
    for column in ("passengers", "room_share_max", "room_share_min", "room_type", "train_class", "alt_mobile"):
        op.drop_column("booking_slips", column)
