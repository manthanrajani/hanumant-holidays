"""Booking slips: office/phone bookings with a printable bill, numbered from 800.

Revision ID: 0003
Revises: 0002
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("CREATE SEQUENCE booking_slip_no_seq START WITH 800")
    op.create_table(
        "booking_slips",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("slip_no", sa.Integer(), server_default=sa.text("nextval('booking_slip_no_seq')"), nullable=False),
        sa.Column("package_id", sa.Uuid(), nullable=True),
        sa.Column("tour_name", sa.String(length=160), nullable=False),
        sa.Column("customer_name", sa.String(length=80), nullable=False),
        sa.Column("mobile", sa.String(length=20), nullable=False),
        sa.Column("booking_date", sa.Date(), nullable=False),
        sa.Column("tour_date", sa.Date(), nullable=True),
        sa.Column("adults", sa.SmallInteger(), nullable=False),
        sa.Column("children", sa.SmallInteger(), nullable=False),
        sa.Column("adult_price", sa.Integer(), nullable=False),
        sa.Column("child_price", sa.Integer(), nullable=False),
        sa.Column("amount_total", sa.Integer(), nullable=False),
        sa.Column("amount_paid", sa.Integer(), nullable=False),
        sa.Column("payments", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("share_token", sa.String(length=48), nullable=False),
        sa.Column("created_by_id", sa.Uuid(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("adults >= 1 AND children >= 0", name=op.f("ck_booking_slips_party")),
        sa.CheckConstraint("adult_price >= 0 AND child_price >= 0", name=op.f("ck_booking_slips_prices")),
        sa.CheckConstraint(
            "amount_paid >= 0 AND amount_paid <= amount_total", name=op.f("ck_booking_slips_paid")
        ),
        sa.ForeignKeyConstraint(
            ["created_by_id"], ["users.id"], name=op.f("fk_booking_slips_created_by_id_users"), ondelete="SET NULL"
        ),
        sa.ForeignKeyConstraint(
            ["package_id"], ["packages.id"], name=op.f("fk_booking_slips_package_id_packages"), ondelete="SET NULL"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_booking_slips")),
        sa.UniqueConstraint("share_token", name=op.f("uq_booking_slips_share_token")),
        sa.UniqueConstraint("slip_no", name=op.f("uq_booking_slips_slip_no")),
    )
    op.execute("ALTER SEQUENCE booking_slip_no_seq OWNED BY booking_slips.slip_no")
    op.create_index(op.f("ix_booking_slips_mobile"), "booking_slips", ["mobile"])
    op.create_index(op.f("ix_booking_slips_package_id"), "booking_slips", ["package_id"])


def downgrade() -> None:
    op.drop_index(op.f("ix_booking_slips_package_id"), table_name="booking_slips")
    op.drop_index(op.f("ix_booking_slips_mobile"), table_name="booking_slips")
    op.drop_table("booking_slips")  # drops the OWNED BY sequence too
