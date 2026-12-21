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
    "protocol:any": "Read and edit every protocol, whoever its members",
}

ROLES: dict[str, set[str]] = {
    "admin": set(PERMISSIONS),
    "editor": {"protocol:create", "library:edit", "file:write"},
    "viewer": set(),
}

ROLE_ORDER = ["admin", "editor", "viewer"]


def allows(role: str, permission: str) -> bool:
    return permission in ROLES.get(role, set())
