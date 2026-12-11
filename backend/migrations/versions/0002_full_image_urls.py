"""Store full image URLs instead of bare Unsplash photo ids.

Early seeds copied the frontend's sample data, which keeps Unsplash ids like
`1612438214708-f428a707dd4e`. Admin uploads are full URLs, so everything is now a URL.

Revision ID: 0002
Revises: 0001
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ID = r"^\d{10,}-[0-9a-f]{6,}$"
URL = "'https://images.unsplash.com/photo-' || {col} || '?auto=format&fit=crop&q=80'"

COLUMNS = [
    ("destinations", "image"),
    ("packages", "cover_image"),
    ("package_images", "url"),
    ("testimonials", "photo_url"),
    ("blog_posts", "cover_image"),
    ("banners", "image"),
]


def upgrade() -> None:
    for table, col in COLUMNS:
        op.execute(f"UPDATE {table} SET {col} = {URL.format(col=col)} WHERE {col} ~ '{ID}'")  # noqa: S608 - constants only
    # destinations.gallery is a JSONB array of strings.
    op.execute(
        f"""
        UPDATE destinations SET gallery = (
            SELECT coalesce(jsonb_agg(CASE WHEN v ~ '{ID}' THEN {URL.format(col="v")} ELSE v END ORDER BY n), '[]'::jsonb)
            FROM jsonb_array_elements_text(gallery) WITH ORDINALITY AS g(v, n)
        )
        WHERE jsonb_typeof(gallery) = 'array'
          AND EXISTS (SELECT 1 FROM jsonb_array_elements_text(gallery) AS e(v) WHERE v ~ '{ID}')
        """  # noqa: S608 - constants only
    )


def downgrade() -> None:
    # Full URLs work everywhere the ids did; nothing to undo.
    pass
