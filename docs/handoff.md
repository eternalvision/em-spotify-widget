# Handoff: ecmact 3.1.2 (2026-12-22)

State: issue #4 done on branch `feature/4-ecmact-3-1-2`, committed locally; reviewed by `sdd-reviewer` (Opus 5.6) on 2026-12-22, no Critical or Important findings, two Minor fixed; not pushed, not deployed. Next: the owner's review and "push", then PR.

`main` also has the `/open` route (c7f31ab, no issue or PR), live in production, checked 2026-12-22 (302 to the playing track).

Done: `packages/widget` moved to `ecmact@^3.1.2` with no source change; a test in `lists.test.ts` checks that the `computed`s of a removed row stop running (D26).

Before that: the migration from ecmact 2.6.1 to 3.x was merged by PR #2 (4ae755f, issue #1) and deployed on 2026-12-06 (Worker version d16ce642), production checked then. Fixtures and comparison tools are in `packages/widget/fixtures` (`npm run fixtures | capture | compare`). `.baseline.local/` (2.x build and captures) and `.compare.local/` are git-ignored.

Open questions: none.

Risks: `cover-colors` depends on the CORS of `i.scdn.co`; the configurator page is exposed to page CSS (intended difference 7).

Decisions (do not reopen; full text in `docs/decisions.md`): D1-D26. D2/D3 one shadow root per widget; D4 raw attributes; D5 one branch, squash; D7 no size limit; D8/D14 `cover-colors` works, reads `thumbUrl`; D10/D19 values that change as custom properties; D18 rows keyed by `url#n`; D24 intended differences 7 (configurator not held to S02/S05) and 8 (no ghost cover for an unchanged address).

Materials: `docs/plans/2026-12-06-ecmact-3-migration-spec.md`, `docs/plans/2026-12-06-ecmact-3-migration-plan.md`, `docs/sessions/06122026-Ecmact3Migration/comparison-report.html`.
