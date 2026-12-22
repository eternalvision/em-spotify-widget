# Handoff: ecmact 3.1.2 (2026-12-22)

State: done. PR #5 squash-merged into `main` (41fc9b3), issue #4 closed, deployed on 2026-12-22 (Worker version a959ae24; the version before it, for a rollback, is 56708075).

Checked before the deploy in the built-in browser: the 3.1.1 build that was in production against the 3.1.2 build, 54 fixture runs (every scenario clean and with hostile CSS, the configurator, rows between polls, a track change), 0 differences. Checked in production: `/api/*` 200, `widget.js` equals the build, the nine widgets render without console errors (nothing was playing, so the now playing widgets were seen idle only).

`main` also has the `/open` route (c7f31ab, no issue or PR), live in production, checked 2026-12-22 (302 to the playing track).

Done: `packages/widget` moved to `ecmact@^3.1.2` with no source change; a test in `lists.test.ts` checks that the `computed`s of a removed row stop running (D26).

Before that: the migration from ecmact 2.6.1 to 3.x was merged by PR #2 (4ae755f, issue #1) and deployed on 2026-12-06 (Worker version d16ce642), production checked then. Fixtures and comparison tools are in `packages/widget/fixtures` (`npm run fixtures | capture | compare`). `.baseline.local/` (2.x build and captures) and `.compare.local/` are git-ignored.

Open question: the profile card shows "0 followers". Spotify removed `followers` from the user and artist objects (Web API changelog of February 2026, not restored in December 2026), and `resources.ts` and `parse.ts` turn the missing field into 0. Proposed: `null` when unknown and no line in the card; waits for the owner.

Risks: `cover-colors` depends on the CORS of `i.scdn.co`; the configurator page is exposed to page CSS (intended difference 7).

Decisions (do not reopen; full text in `docs/decisions.md`): D1-D26. D2/D3 one shadow root per widget; D4 raw attributes; D5 one branch, squash; D7 no size limit; D8/D14 `cover-colors` works, reads `thumbUrl`; D10/D19 values that change as custom properties; D18 rows keyed by `url#n`; D24 intended differences 7 (configurator not held to S02/S05) and 8 (no ghost cover for an unchanged address).

Materials: `docs/plans/2026-12-06-ecmact-3-migration-spec.md`, `docs/plans/2026-12-06-ecmact-3-migration-plan.md`, `docs/sessions/06122026-Ecmact3Migration/comparison-report.html`.
