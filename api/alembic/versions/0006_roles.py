"""roles in the database

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-22 14:00:00
"""

from datetime import UTC, datetime

import sqlalchemy as sa

from alembic import op

revision = '0006'
down_revision = '0005'
branch_labels = None
depends_on = None

# The roles of before, as they were in code (the admin's permissions are all of them, whatever is
# stored); `protocol:write` is new: what made the viewer read-only in a protocol it is a member of.
SYSTEM_ROLES = [
    ("admin", "Administrateur", "Administrator",
     "Gère les comptes, les rôles, les réglages et la réinitialisation ; lit et modifie chaque protocole, voit les statistiques.",
     "Manages the accounts, the roles, the settings and the reset; reads and edits every protocol, sees the statistics.",
     []),
    ("editor", "Éditeur", "Editor",
     "Crée des protocoles et tient les bibliothèques de l'instance (personnes, templates, modèles de données, coûts).",
     "Creates protocols and keeps the instance's libraries (people, templates, data models, costs).",
     ["protocol:create", "protocol:write", "library:edit", "file:write", "status:restricted"]),
    ("investigator", "Investigateur", "Investigator",
     "Crée ses protocoles et les modifie ; lit les bibliothèques sans les modifier. Le rôle d'un nouveau compte.",
     "Creates their own protocols and edits them; reads the libraries without editing them. A new account's role.",
     ["protocol:create", "protocol:write", "file:write"]),
    ("reviewer", "Relecteur", "Reviewer",
     "Lit chaque protocole et les statistiques, sans rien modifier (un comité scientifique, un DPO).",
     "Reads every protocol and the statistics, without changing anything (a scientific committee, a DPO).",
     ["protocol:read-any", "activity:read", "stats:read"]),
    ("viewer", "Lecteur", "Viewer",
     "Lit les protocoles partagés avec lui et les bibliothèques, sans rien modifier.",
     "Reads the protocols shared with them and the libraries, without changing anything.",
     []),
]


def upgrade() -> None:
    roles = op.create_table(
        'roles',
        sa.Column('id', sa.String(length=50), nullable=False),
        sa.Column('label', sa.JSON(), nullable=False),
        sa.Column('description', sa.JSON(), nullable=False),
        sa.Column('system', sa.Boolean(), nullable=False),
        sa.Column('permissions', sa.JSON(), nullable=False),
        sa.Column('position', sa.Integer(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id'),
    )
    at = datetime.now(UTC)
    op.bulk_insert(roles, [
        {"id": rid, "label": {"fr": fr, "en": en}, "description": {"fr": dfr, "en": den}, "system": True, "permissions": perms, "position": i, "created_at": at}
        for i, (rid, fr, en, dfr, den, perms) in enumerate(SYSTEM_ROLES)
    ])


def downgrade() -> None:
    op.drop_table('roles')
