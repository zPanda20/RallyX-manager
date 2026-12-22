# Requests between lanes

If you need a change in a file your lane doesn't own (see `docs/OWNERSHIP.md`), don't make it. Add a section to `docs/requests/<your-lane>.md` (create it if needed) and include it in your PR:

```md
## <short title>   (status: open)
- **To:** <lane that owns the file>
- **File(s):** src/sim/types.ts
- **Need:** what you need and why, as concretely as possible (field names, types).
- **Workaround meanwhile:** what you did in your own files to keep going.
```

The owning lane, or Luke for contracts, picks it up, does it in its own PR and marks the request `(status: done in #<PR>)`.
