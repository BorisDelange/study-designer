# Roadmap

Three phases, in order. Work happens on the `dev` branch and is merged into `main` (the deployed
site) at the end of each step that leaves the app working.

## Phase 1: foundations

Bring in what makes Linkr workable for people and agents: docs an agent can follow, automated
tests, a visible version.

- [x] `dev` branch
- [x] `AGENTS.md` kept minimal, pointing to `docs/` (`CLAUDE.md` imports it, so Claude Code and
      tools reading `AGENTS.md`, such as opencode, share one file)
- [x] `docs/`: map, conventions, architecture (corrected against the code: sections, routing,
      persistence), testing, planning
- [x] Footer: version, commit linked to Framagit, license, source code link
- [x] Layout: the app fills the window, the sidebar reaches the bottom
- [x] Unit tests (Vitest): SQL builder, persistence and migration, Markdown export, references,
      concept sets, FR/EN label parity
- [x] End-to-end journeys (Playwright) on the production build
- [x] Pre-push hook (typecheck + unit tests), CI `test` stage
- [x] Typecheck clean (4 errors fixed), FR/EN labels in parity (7 unused EN keys removed)
- [x] Fixes found on the way: last edit lost on a reload within 300 ms; favicon not committed
      (`public/` was gitignored); `site` set to the deployed URL

## Phase 2: UI, client-only

UI work on the client-only app, from the user's list, plus what phase 1 surfaced. The open items
are in the [planner](README.md#build). Each UI
change gets a journey when it changes what a user does, and the layout journey guards the shell.

## Phase 3: server mode

A second deployment where projects live on a server, with the client-only site kept as is. Plan,
steps and open questions: [dual-mode-plan.md](dual-mode-plan.md).
