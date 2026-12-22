# Git sync in server mode

Status: decided 2026-12-22 (§8), not built yet. Pull comes in a second phase.
Linkr 2.4.7 (`../linkr`) was read for this on 2026-12-22: `apps/api/app/services/git_service.py`,
`routes/git.py`, the models `git_credential`, `git_sync_state`, `git_proposal` and
`git_content_status`, `core/crypto.py`, `web/src/components/versioning/`, and its tests. Linkr is
AGPL, so we take its design only and copy none of its code.

## 1. Goal

In server mode, each versioned element gets a **Git repository** panel, as in Linkr. It
links the element to a remote repository (GitLab, GitHub, Framagit, a hospital's own forge), shows
what changed since the last sync, and pushes a commit. Pulling back what others pushed is the
second phase (§7). Client-only
mode keeps the archive alone: there, git would be a call from the browser carrying a token. It
shows Linkr's notice that git needs the server, as it already does.

What this changes in the network rule: **the server calls out only when a user acts** (verify,
push, pull), only to the remote that element is linked to, and only to a host that passes the
guard of §5. It still sends no telemetry. AGENTS.md and the list of calls in `architecture.md` are
updated in the same change.

## 2. What we take from Linkr, and what we leave

| Linkr | Study Designer |
|---|---|
| The git CLI through `subprocess` (in a thread), with no git library | **Yes.** Git is in the API image (`apt install git`); a missing git disables the tab with a clear message (`/health` says so) |
| One working copy per element under the data folder, a scratch area: each operation fetches the remote branch, resets to it, then lays the export over it | **Yes**: `data/git/protocols/<id>/` and `data/git/instance/` |
| What is versioned is the export tree, the same files as the ZIP | **Yes.** The tree is the one the browser already writes: a protocol's backup folder, or the archive (`archive.ts`). No new format, no Python twin (dual-mode plan §3.1) |
| Tokens per user and per host, AES-256-GCM, with the row's identity as associated data, never sent back | **Yes**, the same scheme |
| `{url, branch}` on each element, credentials removed from URLs | **Yes**, in a table `git_remotes` rather than a column on each kind (the instance has no row of its own) |
| Two cursors: `synced_oid` (the last commit both sides agreed on) and `reviewed_oid` (the remote head the user has decided on). A push is refused (`pull_required`) when the remote moved past `reviewed_oid` | **Yes**: this is what keeps a push from wiping out someone else's work |
| Pull as a 3-way merge item by item (paragraphs, JSON fields, lines) | **Second phase** (§7). The first phase pushes only, with the no-clobber guard |
| Merge requests (`git_proposals`), a review policy | **No.** Linkr has switched them off since 2026-11-05 |
| Git LFS, data files marked for versioning | **No.** The attachments go in the tree as plain files, within `SD_MAX_FILE_MB` |
| Git-linked children as pointers (`git-links.json`, `git_content_status`) | **Yes, for the instance**: its repository holds `git-links.json`, the repositories of its protocols, templates and cost tables, which the portal's build already reads. No `git_content_status` (no clone in the first phase) |
| Push and clone as background jobs past 20 s (`core/deferred.py`) | **Later**, if trees grow: a protocol is ~40 KB plus its attachments |
| No permission of its own: a push needs the element's `<kind>:write` | **A permission of its own**, `git:sync` (§4.5) |
| A *Versioning* entry in the workspace's and the project's sidebar, a *Versioning* tab on the other entities' pages | **The same** (§3) |
| A push has no audit entry of its own | **We log it**: connect, push (commit, file count), pull, disconnect go to the activity log |

## 3. Scope: what has a repository, and where its panel is

Decided 2026-12-22: one repository per element, as Linkr has one per entity.

| Element | Its repository holds | Its panel |
|---|---|---|
| **The Study Designer** (the instance) | `entity.json` (`type: "study-designer"`), `git-links.json` (the repositories of its protocols, templates and cost tables that are linked to one, each with its ref), and what belongs to the instance: `authors/`, `organizations/`, `settings/` (badge categories, statuses, functions). The format the portal's build already reads (`demo-study-designer`) | *Versioning & export* in the site's sidebar: a *Git repository* tab first, then Export and Import. The admin only |
| **A protocol** | its backup folder at the root: `entity.json` (`type: "study-protocol"`), `protocol.json`, `README.md`, `README.fr.md`, `attachments/` | a *Versioning* entry in the protocol's sidebar, by *Backup & export*. Its writers |
| **A protocol template** | its folder as the Templates page exports it: `entity.json`, `template.json`, `README.md`, `README.fr.md`, `exports/<id>.docx`, `attachments/` | a *Versioning* tab on the template's page, after Licence. Those who edit the library |
| **A cost reference** | its folder: `entity.json`, `cost-table.json`, `README.md`, `README.fr.md`, `attachments/` | a *Versioning* tab on the table's page. Those who edit the library |

People and organisations belong to the Study Designer's repository. **Data models** have no
repository: they are read-only here (they come from Linkr or the default content).

A push of the instance writes in `git-links.json` only the elements linked to a repository, with
their branch: an element still unlinked is listed in the panel as *not versioned* and left out.

## 4. How it works

### 4.1 Data model (migration 0007)

- `git_credentials`: `user_id`, `host` (lowercase, port kept unless it is the default one),
  `secret` (sealed), `created_at`. Unique on (user, host).
- `git_remotes`: `scope` (`instance` | `protocol` | `template` | `cost-reference`), `entity_id`
  (null for the instance), `url`,
  `branch`, `synced_oid`, `reviewed_oid`, `linked_by`, `linked_at`, `checked_at`. Unique on
  (scope, entity_id). Deleting a protocol deletes its row and its working copy.
- The key: `SD_ENCRYPTION_KEY`, or else `data/encryption.key` (written with mode 0600). It is
  kept apart from `secret.key`, so that changing the session secret does not lose the tokens.
  Old keys go in `SD_ENCRYPTION_OLD_KEYS`, for rotation. New dependency: `cryptography`
  (Apache-2.0 / BSD).

### 4.2 Routes (`/git`)

- `POST /git/verify-remote {url, token?}`: runs `git ls-remote --symref`, returns the branches
  and the default branch, or `auth_required` when a private repository is reached without a
  token. On success the token is stored for (user, host).
- `PUT /git/host-token {host, token}` and `GET /git/host-token?host=`: set a token, or say whether
  one exists (the token itself is never returned). `DELETE` removes it.
- Per element, `/git/{scope}/{id}/…` (`/git/instance/…` for the instance; a template and a
  cost reference by their id in their library):
  - `PUT link {url, branch}`, `DELETE link`;
  - `GET sync-state`: cheap (`ls-remote` plus `merge-base --is-ancestor`), returns `behind`,
    `diverged`, the remote head;
  - `POST status` (multipart: the tree as a ZIP, built by the page): the files added, modified,
    deleted and renamed, with their size;
  - `POST diff {path}`: before and after for one file, bounded (256 KB, 1000 lines);
  - `POST commit-push` (the ZIP, a message, optionally `paths[]` for a selection): refused with
    `pull_required` if the remote is past `reviewed_oid`. The commit's author is "Study Designer
    <versioning@study-designer>", and the person who pushed is named in the message, as in Linkr
    (no account e-mail goes to the remote);
  - second phase: `GET pull` (the remote tree as a ZIP, its head in `X-Git-Oid`) and
    `POST sync-state` once the pull is resolved.

The server never reads the documents (dual-mode plan §3.1). It unpacks the ZIP the page sent into
the working copy, behind the server's ZIP guard (bounds, no path outside the tree, no `.git` in
any spelling).

### 4.3 Push, from the page

1. The page builds the tree with the code that writes the archive and the backup.
2. `status` lists the changed files, with checkboxes (all ticked) and a diff per file.
3. A commit message (required), then *Commit & push*.
4. If the remote moved, the push is refused and the band says *Pull first*.

### 4.4 When the remote moved

In the first phase there is no pull: a push refused with `pull_required` says the remote has
commits this instance does not have, and offers *Overwrite the remote*, after a confirmation in
red, which resets `reviewed_oid` to the remote head and pushes. The pull of §7 replaces that.

### 4.5 Permissions

- A new permission, **`git:sync`**, in the catalogue's *Instance* group, given by the migration
  to the editor and investigator roles. Linkr has none (a push needs the entity's write); here an
  instance in an SPE can take it away from every role, so that nothing leaves the instance.
- A protocol: reading its status and diffs needs read access to it; linking it and pushing need
  `protocol:write` on it and `git:sync`.
- A template or a cost reference: `library:edit` and `git:sync`.
- The instance: the admin only, since its tree holds the people and the instance's settings.
- A kill switch for the operator: `SD_GIT_ENABLED` (true by default). When it is false, the routes
  answer 404, and the tab says git is turned off on this instance.

## 5. Security (Linkr's measures, rewritten)

- **Remotes allowed**: `https://`, `ssh://` and `user@host:path` only. No local path, `file://`,
  `ext::`, nor a host starting with `-`. `SD_GIT_ALLOW_LOCAL_REMOTES` is for the tests only.
- **SSRF guard**: the host of an https remote is resolved, and loopback, private, link-local,
  reserved, multicast and unspecified addresses are refused, as are `*.localhost` and hosts
  with percent-encoding. `SD_GIT_ALLOWED_HOSTS` (set by the operator) allows a hospital's internal
  forge, and plain http to it. DNS rebinding is an accepted risk, as in Linkr, and is written down
  in the docs.
- **ssh**: accepted with the server's own ssh setup (no ssh keys per user). The error text is hidden
  from the user.
- **Git's environment**: `GIT_TERMINAL_PROMPT=0`, a temporary `HOME`, `GIT_CONFIG_NOSYSTEM=1`, no
  credential helper, `http.followRedirects=false`, `GIT_ALLOW_PROTOCOL=https:ssh`. The token is
  put in the URL (`oauth2:<token>@`) for one call only and scrubbed from every error message.
- **Input checks**: branch names match `^[A-Za-z0-9_][\w./-]*$`, commit ids are hex, and tree
  paths are checked. This blocks option injection.
- **Limits**: 120 s per git call, and the tree is bounded by the archive's guard (`zip-guard`
  twin). One lock per working copy (the API runs as a single process already).

## 6. Steps

| # | Step | Effort |
|---|---|---|
| 1 | `crypto.py` (seal and open, key file, rotation), `git_credentials`, `git_remotes`, migration, `host-token` and `verify-remote` routes, the remote guard of §5. pytest: the crypto, the guard (every refused form), verify against a local bare repository | M |
| 2 | `git_service.py`: working copy, fetch and reset, unpacking the ZIP, status, diff, commit and push with the `pull_required` guard, `sync-state`. pytest on a local bare repository, two accounts pushing in turn | M |
| 3 | The routes for the four scopes, `git:sync` in the catalogue and the roles, the activity log, `SD_GIT_ENABLED`; `/health` says whether git is there | S |
| 4 | The panel, shared (`GitRepositoryPanel`): connect form, toolbar with branch, *Refresh*, *Settings* dialog with token and *Disconnect*, file list with checkboxes and diff dialog, commit message, push, the band when the remote moved. Labels in FR and EN | M |
| 5 | Mounted four times: the *Git repository* tab of *Versioning & export*, the protocol's *Versioning* page, the template's and the cost table's *Versioning* tab. The trees: a protocol's, a template's and a cost table's folder (the writers exist), the instance's (`entity.json`, `git-links.json`, people, organisations, settings). Vitest for the instance's tree | M |
| 6 | Server e2e: link a protocol to a local bare repository, push, push again with nothing changed, push refused after a commit on the remote. Docs: `architecture.md` (*Git*), the network rule in AGENTS.md, `testing.md`; the tutorials on `linkr-website` | M |

About 5 days in all (L). Steps 1 to 3 are the server and can be tested alone: **done** (2026-12-22,
`api/tests/test_git.py`), with the server's half of step 6's docs. Next: steps 4 and 5.

## 7. Later

- **Pull (second phase)**: `GET pull`, then either the archive import's conflict queue (Replace /
  Keep both / Keep mine, per element) or Linkr's merge item by item (`three-way.ts`: sections of a
  protocol, paragraphs of its README). `synced_oid` and `reviewed_oid` are already kept for it.
- Protocol versions as git commits: the history and the diff of a protocol read from its
  repository (see *Versions* in the planner), and *Publish version* as a tagged commit.
- Clone: create a protocol from a repository's URL (Linkr's `POST /clone`).
- Push as a background job if trees grow large.
- Private catalogs, with the token kept on the server through the same `git_credentials`.

## 8. Decided (2026-12-22)

1. **Scope**: a repository per Study Designer, per protocol, per template and per cost reference.
   People and organisations belong to the Study Designer's; data models are read-only, with no
   repository.
2. **Pull**: later, in a second phase.
3. **Permission**: a permission of its own, `git:sync`.
4. **Panels**: in the sidebar for the Study Designer and a protocol, in a tab for the others, as
   in Linkr.
