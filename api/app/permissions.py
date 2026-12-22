"""The roles, in code as Linkr's (`resource:action` catalogues). An account has one global role.

Every signed-in account reads the libraries, the instance's settings, the vocabularies and the
files; what a protocol allows is its members' role (protocols.py). The server enforces these;
the site only hides what a role cannot do.
"""

from __future__ import annotations

PERMISSIONS: dict[str, str] = {
    "protocol:create": "Create protocols",
    "library:edit": "Edit the libraries: people, organisations, templates, data models, cost tables, badge categories",
    "file:write": "Upload files (attachments, Word files of templates)",
    "vocabulary:import": "Import vocabularies and data dictionaries for the instance",
    "instance:edit": "Edit the instance's summary, organisation and catalogs",
    "instance:reset": "Reset a kind of the instance's data",
    "user:manage": "Create accounts, set their role, deactivate them",
    "activity:read": "Read the activity log",
    "protocol:read-any": "Read every protocol, whoever its members",
    "protocol:edit-any": "Edit every protocol, whoever its members",
    "stats:read": "Read the statistics of every protocol",
    "status:restricted": "Set or take off the statuses reserved to the research team",
}

ROLES: dict[str, set[str]] = {
    "admin": set(PERMISSIONS),
    # Keeps the instance's libraries: templates, people, cost tables, data models.
    "editor": {"protocol:create", "library:edit", "file:write", "status:restricted"},
    # A new account's: writes their own protocols, reads the libraries.
    "investigator": {"protocol:create", "file:write"},
    # A scientific committee, a DPO: reads every protocol and the statistics, edits none.
    "reviewer": {"protocol:read-any", "activity:read", "stats:read"},
    "viewer": set(),
}

ROLE_ORDER = ["admin", "editor", "investigator", "reviewer", "viewer"]

# What a new account is given unless its creator picks another.
DEFAULT_ROLE = "investigator"


def allows(role: str, permission: str) -> bool:
    return permission in ROLES.get(role, set())
