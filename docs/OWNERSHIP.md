# Lanes and ownership

Several Claude Code sessions build this game at the same time. Each session is a **lane**, and each lane owns certain files. **Only edit files your lane owns.** If you need something changed in a file another lane owns, write a request in `docs/requests/<your-lane>.md` (see that folder's README) and carry on with a stub or workaround.

| Lane | Who | Owns |
|---|---|---|
| **World** | The original Claude Code session (built milestones 1–3 and the tracks) | `tracks/`, `src/track/`, `src/sim/`, `config/drama.json`, `src/car/`, `src/livery/`, `src/preview/`, `src/trackPreview/`, `livery-preview.html`, `track-preview.html`, `scripts/` (except files another lane adds), `src/audio/` (new), `docs/tracks.md`, `docs/race-sim.md`, `docs/car-model.md`, `docs/liveries.md` |
| **Broadcast** | New session | `src/broadcast/` (new), `src/race/`, `src/render/`, `race.html`, `docs/broadcast.md` (new) |
| **Series** | New session | `src/series/` (new), `index.html` and any new menu/management pages in the repo root (e.g. `season.html`, `spectator.html`), `config/format.json` and `config/points.json` (new), `docs/series.md` (new) |
| **Liveries** | Luke's livery chat on claude.ai (commits through Luke) | `liveries/*.png`, `liveries/liveries.json`, `data/teams.json` (team names, colours, driver names, numbers) |
| **Luke** | The boss | `CLAUDE.md`, `docs/OWNERSHIP.md`, `docs/CONTRACTS.md`, `src/contracts/`, merging PRs |

## Shared files: rules

- **`src/contracts/`** is the agreed hand-off between lanes. Never change it on your own. Request the change, and Luke applies it once.
- **`src/sim/types.ts`**: World owns it, but Broadcast and Series rely on it. World may *add* fields and event types freely. Renaming or removing anything needs a request first.
- **`package.json` / `package-lock.json`**: add a dependency only if you really need it. Say so in the PR description. If both change in two PRs, the second one updates from `main` and reruns `npm install`.
- **`vite.config.ts`**: you don't need to touch it. Every `.html` file in the repo root is built automatically.
- **`src/style.css`**: global styles. Don't edit it. Put your lane's styles in your own CSS file.
- **`data/teams.json`**: Liveries owns it. Series reads it through `src/sim/field.ts` (`TEAMS`, `DRIVERS`). Don't hard-code team or driver lists anywhere else.

## Git workflow (every lane)

1. Each session works in **its own copy of the repo** (its own clone, worktree or cloud sandbox). Never two sessions in one folder.
2. Branch from the latest `main`: `lane/<lane>-<topic>`, e.g. `lane/broadcast-director`.
3. Keep PRs small: one feature, mergeable in a day or less.
4. Before opening a PR: `git fetch origin && git rebase origin/main`. Then run `npm run build` and `npm run race`, both of which must pass, and commit screenshots of anything visual.
5. Open the PR into `main` with a short description: what changed, how to see it, and any requests made.
6. Luke merges PRs one at a time. When `main` moves, rebase your branch before you continue.
