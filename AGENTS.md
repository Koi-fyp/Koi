# AGENTS.md

<!-- KOI exhibit team rules (added batch 11, 2026-12-05) -->
## KOI exhibit: read first
Read **docs/TEAM_HANDOFF_EXHIBIT.md** before changing anything. What is live: docs/DEPLOYED.md.

Workflow rules (summary; the handoff doc is authoritative):
- Only Ahmad deploys. Never run `go_live.bat`, any deploy `.bat`, or `modal deploy`.
- Work on `fatima/<topic>` branches created from `origin/release/exhibit`; PRs into `release/exhibit`.
- Merge tiers: web UI/styling PRs may be self-merged after `npx jest`, `npm run typecheck` and `npm run build` pass locally. Care logic, notifications and chat prompts: ping Ahmad first. Ahmad only: `firestore.rules`, crisis/handoff code, the avatar conversation page and camera window, deploy scripts (go_live, bats, `deploy/`), koi-ai.
- No force pushes, no branch or tag deletion.
- Crisis/handoff logic is frozen pending Ahmad's decision. The avatar conversation page and camera window are protected.
- Prefix test data with `TEST-`. Close care tabs when not testing (Firestore Spark: 50k reads/day, resets 13:00 PKT).
- Never write keys, tokens, passwords or `.env` contents into code, docs, PRs, prompts or screenshots.
<!-- end KOI exhibit team rules -->
