# Test Audit Log

Chronological log of test audits run via the `update-tests` skill. Newest entry on top, under the
template. Each audit covers the range from the previous entry's `Last audited commit` up to the
`HEAD` at audit time.

> The skill reads the topmost `Last audited commit:` to know where to start the next audit.

---

## Template (copy for each new audit)

```
## YYYY-MM-DD: <short title>

- Range: <from>..<head>  (<N> commits)
- Last audited commit: <head sha>
- Added: <tests, one line each, with file>
- Updated: <…>
- Removed: <…>
- Left for later: <what needs a test but was not written, and why>
```

---
