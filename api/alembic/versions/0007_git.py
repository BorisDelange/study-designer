"""git: tokens per user and host, linked elements, and the git:sync permission

Revision ID: 0007
Revises: 0006
Create Date: 2026-12-22 16:00:00
"""

import sqlalchemy as sa

from alembic import op

revision = '0007'
down_revision = '0006'
branch_labels = None
depends_on = None

# The roles that link and push what they edit: the two that write.
GIVEN = ("editor", "investigator")


def upgrade() -> None:
    op.create_table(
        'git_credentials',
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('host', sa.String(length=255), nullable=False),
        sa.Column('secret', sa.String(length=4096), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('user_id', 'host'),
    )
    op.create_table(
        'git_remotes',
        sa.Column('scope', sa.String(length=20), nullable=False),
        sa.Column('entity_id', sa.String(length=100), nullable=False),
        sa.Column('url', sa.String(length=1024), nullable=False),
        sa.Column('branch', sa.String(length=255), nullable=False),
        sa.Column('synced_oid', sa.String(length=40), nullable=True),
        sa.Column('reviewed_oid', sa.String(length=40), nullable=True),
        sa.Column('linked_by', sa.Integer(), nullable=True),
        sa.Column('linked_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('pushed_at', sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(['linked_by'], ['users.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('scope', 'entity_id'),
    )
    roles = sa.table('roles', sa.column('id', sa.String), sa.column('permissions', sa.JSON))
    bind = op.get_bind()
    for rid, perms in bind.execute(sa.select(roles.c.id, roles.c.permissions).where(roles.c.id.in_(GIVEN))):
        if "git:sync" not in (perms or []):
            bind.execute(roles.update().where(roles.c.id == rid).values(permissions=[*(perms or []), "git:sync"]))


def downgrade() -> None:
    roles = sa.table('roles', sa.column('id', sa.String), sa.column('permissions', sa.JSON))
    bind = op.get_bind()
    for rid, perms in bind.execute(sa.select(roles.c.id, roles.c.permissions)):
        if "git:sync" in (perms or []):
            bind.execute(roles.update().where(roles.c.id == rid).values(permissions=[p for p in perms if p != "git:sync"]))
    op.drop_table('git_remotes')
    op.drop_table('git_credentials')
