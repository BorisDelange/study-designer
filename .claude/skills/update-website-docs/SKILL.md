---
name: update-website-docs
description: Write or update Study Designer's user tutorials on linkr-website (linkr.interhop.org, /resources/sd-*), bilingual FR/EN Astro + MDX, so they describe the app as it is. Use when a Study Designer feature or workflow changed (a page, a dialog, an export, a label), when a code review says a tutorial is stale or missing, or when the user asks to document something on the website.
argument-hint: "[<git range> | <topic>]"
---

# Update Study Designer's tutorials on linkr-website

Study Designer's user documentation lives in a **separate repo**, `../linkr-website` (from this
repo's root), deployed at **https://linkr.interhop.org**. It is the series *Utiliser le Study
Designer* / *Using Study Designer* in the **resources** section, not in `/docs` (which is Linkr's):

| What | Where (in linkr-website) |
|---|---|
| The FR pages | `src/pages/resources/sd-<slug>.mdx` |
| The EN pages | `src/pages/en/resources/sd-<slug>.mdx` |
| The series and its order (prev/next) | `src/data/resources-nav.ts`, block `sd-tutorials` |
| Titles and descriptions, FR and EN | `src/lib/i18n.ts`, keys `learn.sdtuto*.title` / `.desc` |
| The hub cards (reading time, date, `ready`) | `src/pages/resources/index.astro` and `src/pages/en/resources/index.astro` |
| Related articles | `design-study.mdx` (FR and EN) |

That repo's `CLAUDE.md` has the article rules (§ *Article Style Rules (Resources)*): read it first.
In short: an *En résumé* / *Summary* block at the top, `<Takeaways>` before `<NextArticle>` at the
bottom, `<Callout>` for tips, a tone for clinicians who are not developers, a technical term
explained once.

## Before writing anything

1. **Find what changed** for users: the range given, else the commits since the tutorials' last
   update (`git -C ../linkr-website log -1 --format=%cd -- src/pages/resources/sd-*`), then
   `git log --since=<that date> --format=%s` here. Commits describe the behaviour in plain words.
2. **Read the current pages** you are about to touch, in **both** languages, and at least one
   neighbour of the series to match its structure, density and tone.
3. **Check the app, not your memory**: the labels a page names come from this repo's
   `src/lib/i18n.ts` — the `fr` block for the FR page, the `en` block for the EN page. Open the
   component to confirm the path to a feature (page, tab, button, dialog). Running the app
   (`npm run dev` here) to see a screen is fine; screenshots are optional.
4. **Words** follow `docs/ui-patterns.md` § Words: a Word document with placeholders is a
   *template* (in French too), a schema is a *modèle de données*, the re-importable file is a
   *sauvegarde*, the file of everything an *archive*; no *JSON*, *localStorage* where a plain word
   exists.

## Recipes

**Update a page after a change**: edit the FR page, then port the same edit to the EN page (same
headings, same components, same order: the two files mirror each other). Remove what the app no
longer has; a stale tutorial is worse than a short one.

**Add a page to the series**:
1. Add `{ titleKey: "learn.sdtutoN.title", slug: "sd-<slug>", ready: true }` to the `sd-tutorials`
   block of `resources-nav.ts`, at its place in the reading order.
2. Add `learn.sdtutoN.title` and `learn.sdtutoN.desc` to **both** locales of linkr-website's
   `src/lib/i18n.ts`.
3. Create both MDX files (copy a neighbour's frontmatter: `layout`, `title`, `description`,
   `author`, `date`, `minutes`, `index: "N/M"`, `backHref`, `backLabel`), and renumber `index` on
   the other pages of the series.
4. Add the card to both hub pages, and update the section's total reading time (`extraBadge`).
5. Point the previous page's `<NextArticle>` to it, and it to the next one.

## Checks before finishing

From `../linkr-website`:

```bash
# FR/EN pairing of the series — must print nothing
diff <(cd src/pages/resources && ls sd-*.mdx) <(cd src/pages/en/resources && ls sd-*.mdx)

# Every series key exists in both locales — must print nothing
grep -hoE 'sdtuto[0-9]+' src/data/resources-nav.ts src/pages/resources/index.astro src/pages/en/resources/index.astro | sort -u |
  while read n; do for k in "learn.$n.title" "learn.$n.desc"; do
    [ "$(grep -c "\"$k\":" src/lib/i18n.ts)" -eq 2 ] || echo "not in both locales: $k"; done; done

# Internal links of the series resolve — must print nothing
grep -hoE '\((/en)?/resources/[^)#]+' src/pages/resources/sd-*.mdx src/pages/en/resources/sd-*.mdx | tr -d '(' | sort -u |
  while read l; do p=$(echo "$l" | sed 's|^/en/resources|src/pages/en/resources|; s|^/resources|src/pages/resources|');
    [ -f "$p.mdx" ] || [ -f "$p.astro" ] || [ -f "$p/index.astro" ] || echo "BROKEN LINK: $l"; done

npm run build
```

## Committing

Commit in **linkr-website**, not here: English, plain, no emojis, no AI attribution (e.g.
`Study Designer tutorials: protocol templates and the budget`). Do not push unless asked. Developer
docs (`docs/architecture.md`…) stay in this repo; the website carries user-facing pages only.
