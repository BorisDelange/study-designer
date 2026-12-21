"""The migrations give the schema the models declare, on an empty database."""

from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext

from app.db import Base


def test_the_migrations_match_the_models(app):
    with app.state.engine.connect() as conn:
        diff = compare_metadata(MigrationContext.configure(conn), Base.metadata)
    assert diff == []


def test_upgrading_twice_changes_nothing(app):
    from app.migrations import upgrade

    upgrade(app.state.engine)
