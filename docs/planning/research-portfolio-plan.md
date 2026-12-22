# Research portfolio: Study Designer as a hospital's project desk

Status: proposal of 2026-12-22; steps 1 to 5 of §8 built the same day on `dev`, the portal
repository prepared (§7). It builds on server mode ([dual-mode-plan.md](dual-mode-plan.md), built on
`dev`). Where a part also makes sense client-only, it says so. §1 and §2 describe the state
before; what was built, and how it differs from the plan, is in §0.

## 0. What was built (2026-12-22)

1. **Roles**: `investigator` (the default for a new account) and `reviewer`; `protocol:any`
   split into `protocol:read-any` and `protocol:edit-any`; `stats:read`. As §3.
2. **Statuses** configured by the instance (Settings, *Statuses*): labels in both languages,
   colour, stage, restricted (`status:restricted`, checked by the server and logged); each change
   dated in the protocol's `statusHistory`. One list per instance (question 2).
3. **Functions and assignees** (Settings, *Functions*; the Members tab): as §4; a function's
   assignee flag puts its holders on the card and in the *Assigned to* filter.
4. **Facets** (`portfolio-facets.ts`), sent with each write, `GET /protocols/facets`,
   *Recompute* by the admin. As §5, *Where it is computed*.
5. **Statistics page** (`/statistics`): dashboards of widgets (number, bars, line, table; a
   second dimension in a table only), CSV, the library `dashboards`. Difficulty (question 3): no
   score; a choice field in the templates and the indicators both work as they are.

The architecture: `docs/architecture.md`, *Protocol statuses*, *Member functions*, *Statistics*.
Left: teams, comments, notifications and the intake template (§6), the tutorials on
`linkr-website`.

The aim: a hospital (or a research unit) uses one Study Designer instance as the desk where its
research projects arrive and are followed. A researcher opens a project, writes it, submits it. The
research team sees every project, assigns a referent, moves the project through its steps, and
counts what goes through: how many projects, of which kind, at which step, for which call for
projects.

## 1. What is built already

- **Accounts** with one global role each (`api/app/permissions.py`):
  - `admin`: everything, including `protocol:any` (reads and edits every protocol);
  - `editor`: creates protocols, edits the instance's libraries, uploads files;
  - `viewer`: reads only what is shared with them.
- **A protocol's visibility**: its members only (the default), or every account of the instance.
  Each member has a role in it (owner, editor or viewer), set in its *Members* tab.
- **Activity log**: sign-ins, creations, changes, sharing and deletions, read by the admin.
- **Status**: a fixed list in code (`StudyStatus`: draft, submitted, approved, archived), kept in
  the protocol.
- **Badges** with categories (`Category::value`, exclusive or not), filtered on in the protocols
  page.
- **Typed template fields**: choice, multiple choice, yes/no, number, date, date range…, each
  with an optional tag (`template-fields.ts`). These fields are what the statistics in §5 group
  by.

## 2. What is missing for the desk

| Need | Gap |
|---|---|
| An admin who sees and edits everything | Built (`admin`). A role that **reads** everything without editing (a scientific committee, a DPO) is missing. |
| A user who sees nothing but creates and edits their own protocols | Close: `editor` does this but can also edit the shared libraries (templates, people, cost tables). New accounts need a narrower role. |
| Sharing a protocol with other users | Built (members, instance). Sharing with a team or a department is missing. |
| Statuses configured by each centre | Missing: the list is in code. |
| Functions in a protocol (referent, sponsor, methodologist…), like GitLab's assignees | Missing: a member has an access role only. |
| A global view of the activity | Missing: no dashboard. |

## 3. Roles

- **Add `investigator`** (French UI: *Investigateur*, to discuss): creates protocols and uploads
  files (`protocol:create`, `file:write`); edits only the protocols they are a member of; reads
  the libraries without editing them. It becomes the default role of a new account.
- **Keep `editor`** for whoever maintains the libraries: the research team's data manager, or
  the person in charge of the templates.
- **Split `protocol:any`** into `protocol:read-any` and `protocol:edit-any`, and add a
  **`reviewer`** role with `protocol:read-any`, `activity:read` and `stats:read`: it sees every
  protocol and the dashboard, and edits none.
- Roles stay in code, as in Linkr. Roles configured in the app are not in this plan.
- **Teams** (later): a group of accounts (a department, a unit) shared with as one member. It
  needs a `groups` table, its screen in *Users*, and `readable()` to follow the group.

Effort: S for the roles, M for the teams. Each new permission comes with its pytest test and
the site's `useCan()` checks.

## 4. Statuses and functions, configured by the instance

### Statuses

- **A library kind** `protocol-statuses`, edited in Settings (*Study Designer* group, beside the
  badge categories) by the admin (`instance:edit`). Client-only, it lives in `localStorage`, as
  the badge categories do.
- **A status has:**
  - an id, which the protocol stores;
  - a label in French and in English;
  - a colour from Linkr's presets;
  - its place in the list;
  - a **stage**: *open*, *in progress* or *closed*. The dashboard and the filters use the stage
    ("every open project"), whatever the centre names its statuses.
  - optionally, **who may set it**: anyone who edits the protocol, or only accounts with a given
    permission. This stops an author from setting their own project to *approved*.
- **No migration**: the defaults keep today's four ids. A protocol whose status id is no longer
  in the list shows the raw id, marked as unknown, and keeps it.
- **History**: each change of status is appended to the protocol (`statusHistory`: status, date,
  account), in both modes and in the exports. The dashboard counts "submitted in 2026" from it.
  The server also logs the change in its activity log.
- **"Per centre"**: an instance is one centre. A network of centres sharing one instance, each
  with its own list, would need an organisation level that does not exist yet. That stays out of
  this plan (question 2).

### Functions in a protocol (assignees)

- **What a function is**: what someone does in the project (referent, sponsor, methodologist,
  data manager, DPO…). It is separate from the access role (owner, editor, viewer), which says
  what the person can do in the app. One member can hold several functions.
- **A library kind** `member-functions`: id, French and English labels, colour, and an
  **assignee** flag. Functions flagged as assignee show on the protocol's card, in the protocols
  list's filter (*Assigned to me*), and in the dashboard.
- **In the Members tab**, each member gets a function picker beside their role. Server only: a
  member is an account.
- The protocol's **people** (its authors in the directory) stay content, written in the export.
  Tying an account to a person of the directory comes later.

Effort: M for statuses with their history, M for functions.

## 5. The dashboard

A **Statistics** page, shown to accounts with `stats:read` (admin, reviewer). Client-only, it
counts the browser's own protocols, which is of little use but costs nothing.

### What it counts

- **Measures**:
  - the number of protocols;
  - the sum or the median of a number field (a budget, a planned sample size);
  - indicators read from the protocol: how many variables, concept sets, criteria, centres,
    and the budget total.
- **Dimensions**, to group or filter by:
  - status, and status stage;
  - template;
  - assignee;
  - badge category;
  - creation date, last change, or the date a status was reached (by month, quarter or year);
  - a **template field**: choice, multiple choice, yes/no, a number in bins, a date by period.
- **A field across templates**: protocols written with different templates are grouped by the
  field's **tag**. A "single or multicentre" field tagged `[[multicentre]]` in every template
  counts as one dimension. A field without a tag counts within its own template only.
- **Badges**: a filter is a set of badges that must all be present. For example, `AAP::Datae`
  plus `AAP::Déposé` counts the projects submitted to that call. If the submission step is a
  status, then `AAP::Datae` plus the status *submitted* does the same, and the history gives the
  date.
- **Difficulty**: there is no one measure of it, and the plan does not invent a score. Two ways,
  to be chosen (question 3):
  - a choice field in the templates (simple, medium, complex), set by the referent;
  - the indicators above, shown side by side.

### How it is configured

- **A dashboard is a list of widgets.** Each widget has:
  - a title in French and in English;
  - a measure;
  - a dimension to group by, and optionally a second one;
  - filters: statuses, badges, period, template;
  - a display: a number, a bar chart, a table, or a line over time.
- **Library kind** `dashboards`: the instance's dashboards, edited by the admin. Each widget can
  be downloaded as CSV.
- **Charts**: drawn in SVG, with no new dependency (none is in the bundle today). A charting
  library would add weight for a handful of bars and lines.

### Where it is computed

- **Facets**: one pure TypeScript function (`portfolio-facets.ts`, unit tested) reads a protocol
  and its template. It returns the facets: status, history, badges, template, the values of its
  typed fields by tag, and the indicators. A second pure function (`portfolio-stats.ts`) counts
  widgets over facets.
- **Client-only**, both functions run over the stored protocols.
- **In server mode**, the page computes the facets on each save and sends them with the
  document. The server stores them in a column and serves them to `stats:read` accounts through
  `GET /protocols/facets`: one line per protocol, not the documents. The server never
  re-implements the template logic in Python.
- **Trust**: an author could send false facets for their own protocol. That only affects data
  they already write. The admin can recompute every protocol's facets from the documents (an
  action on the page).

Effort: L (facets and their storage M, the page and widget editor L).

## 6. Also needed for a desk (later)

- **Comments on a protocol**: a thread for the exchanges between the author and the research
  team. Today they happen by e-mail, outside the protocol.
- **Notifications**: an e-mail on a status change or an assignment. The server would then call
  an SMTP relay, which breaks today's rule that the server calls nothing outside. It would be off
  by default and configured by the deployment (question 4).
- **An intake template**: a short template for the first request, with the fields the
  dashboard counts. The protocol moves to its full template once accepted (*Change template* is
  built).
- **Due dates on a protocol's tasks**: already planned in
  [protocol-summary-plan.md](protocol-summary-plan.md).

## 7. A Study Designer portal

Linkr's portal (`linkr-portal`) is a repository that holds no content: it names a Linkr
workspace, and its CI builds Linkr with that workspace baked in and publishes it on GitLab Pages.

**For Study Designer, the build already does most of it.** The default content is fetched at
build time from a git repository at a tag (`default-content.config.json`), and
`SD_DEFAULT_CONTENT_URL` / `SD_DEFAULT_CONTENT_REF` override it. A `study-designer-portal`
repository would therefore hold:

- `portal.conf`, which names the content repository (protocols, templates, cost tables) and the
  Study Designer version;
- a build script that fetches Study Designer at that version and builds it with the overrides;
- a `pages` job that runs on push, on a schedule, and by hand.

**What it is for:**

- a public showcase of a team's protocols, which visitors can read and copy into their own
  browser;
- a shared set of templates for a network;
- the public list of a data warehouse's projects. Many French hospitals publish one for patients
  (to check against the CNIL's reference framework for health data warehouses, which asks for
  collective information on the projects).

**What it needs from Study Designer**:

- the content override to reach a private repository with a token, as Linkr's portal does:
  `fetch-default-content.mjs` runs git with the environment it gets, so the portal's credential
  helper reaches it, with no change;
- no **showcase** flag (question 5, decided 2026-12-22): the portal is the client-only app
  (everything in the browser), with the content chosen in the portal preloaded.

**Prepared 2026-12-22** (committed, not yet pushed): `framagit.org/interhop/linkr/study-designer-portal`, from `linkr-portal`
(its `portal.conf`, `scripts/build.sh`, `.gitlab-ci.yml`). It builds Study Designer at
`SD_REF` with `SD_DEFAULT_CONTENT_URL` / `SD_DEFAULT_CONTENT_REF` and publishes `public/`.
Left in Study Designer: a release tag for `SD_REF` to name (it builds `dev` until then), and a
`SITE_URL` for `astro.config.mjs`'s `site`.

## 8. Order

1. Roles: `investigator` and `reviewer`, `protocol:read-any` / `edit-any` (S).
2. Configured statuses with their history (M).
3. Functions and assignees in the Members tab, *Assigned to me* in the filter (M).
4. Facets: the pure functions, stored by the server, `GET /protocols/facets` (M).
5. The Statistics page and its widget editor (L).
6. The portal repository and the showcase flag (S).
7. Teams, comments and notifications, each after its own decision (M each).

## 9. Questions

Decided 2026-12-22 as proposed, to revisit with the first hospital: 1 (`investigator`, the
default; `reviewer`), 2 (one list per instance), 3 (both), 5 (no showcase flag). Open: 4.

1. **Roles**: is `investigator` the right name, and the default for new accounts? Does
   `reviewer` (reads everything, edits nothing) match a scientific committee or a DPO?
2. **Statuses per centre**: is one list per instance enough, or must several centres share one
   instance with their own lists?
3. **Difficulty**: a field the referent sets in the templates, the raw indicators, or both?
4. **Notifications by e-mail**: acceptable, as an option off by default, despite the
   no-outside-calls rule?
5. **Portal**: a plain build of the content, or a showcase build that hides editing?
