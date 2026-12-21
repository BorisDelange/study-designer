# Documentation map

For people and agents working on Study Designer. End-user tutorials live in `../linkr-website`.

## Working on the code

| Document | Read it when |
|---|---|
| [conventions.md](conventions.md) | Before writing code |
| [ui-patterns.md](ui-patterns.md) | Before writing any screen: the shared components and Linkr's UI rules |
| [testing.md](testing.md) | Choosing, running or adding tests |

## How Study Designer works

| Document | Content |
|---|---|
| [architecture.md](architecture.md) | As-built reference: page shell, state, persistence, sections, criteria, SQL, exports, i18n, version, server mode (the API, accounts, sharing, concurrent edits, vocabularies on the server, packaging), network calls, deployment |

## Folders

| Folder | Holds | A file belongs here when |
|---|---|---|
| [planning/](planning/README.md) | The session planner, the roadmap, plans with open work | Work is still open. Start at its README |

When a plan is finished, fold what matters into `architecture.md` and delete it, or keep it under a
`design/` folder if the code still cites its reasoning.
