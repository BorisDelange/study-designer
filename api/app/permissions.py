"""The permissions, in code, and the roles, in the database as Linkr's: an account has one role.

The catalogue of permissions (`resource:action`) is code: adding one is a code change. A role is a
set of them, stored in `roles`: the five the instance starts with are *system* roles, which stay
(their permissions can be changed), and the admin adds others. The admin's own role always holds
every permission, so that changing roles can never lock everyone out.

Every signed-in account reads the libraries, the instance's settings, the vocabularies and the
files; what a protocol allows is its members' role in it (protocols.py). The server enforces these;
the site only hides what a role cannot do.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from app.models import User

PERMISSIONS: dict[str, str] = {
    "protocol:create": "Create protocols",
    "protocol:write": "Edit the protocols they are a member of, as their membership allows",
    "library:edit": "Edit the libraries: people, organisations, templates, data models, cost tables, badge categories",
    "file:write": "Upload files (attachments, Word files of templates)",
    "vocabulary:import": "Import vocabularies and data dictionaries for the instance",
    "instance:edit": "Edit the instance's summary, organisation and catalogs",
    "instance:reset": "Reset a kind of the instance's data",
    "user:manage": "Create accounts, set their role, deactivate them; edit the roles",
    "activity:read": "Read the activity log",
    "protocol:read-any": "Read every protocol, whoever its members",
    "protocol:edit-any": "Edit every protocol, whoever its members",
    "stats:read": "Read the statistics of every protocol",
    "status:restricted": "Set or take off the statuses reserved to the research team",
    "git:sync": "Link what they edit to a git repository and push it there",
}

# The role whose permissions are all of them, always.
ADMIN_ROLE = "admin"

# What a new account is given unless its creator picks another.
DEFAULT_ROLE = "investigator"


def permissions_of(user: User) -> set[str]:
    """What the account's role allows: every permission for the admin, else its role's (of the
    catalogue), none for a role that no longer exists."""
    if user.role == ADMIN_ROLE:
        return set(PERMISSIONS)
    role = user.role_def
    return {p for p in (role.permissions if role else []) if p in PERMISSIONS}


def allows(user: User, permission: str) -> bool:
    return permission in permissions_of(user)
