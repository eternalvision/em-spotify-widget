# Handoff: migration to ecmact 3.1.1 (2026-12-06)

State: done. PR #2 squash-merged into `main` (4ae755f), issue #1 closed, deployed on 2026-12-06 (Worker version d16ce642), production checked: `/api/*` 200, `widget.js` equals the build, `/embed?widget=recent` renders real data without console errors.

Done: ecmact 2.6.1 to 3.1.1 in `packages/widget`; fixtures and comparison tools in `packages/widget/fixtures` (`npm run fixtures | capture | compare`); contract test and snapshot; browser comparison with `docs/sessions/06122026-Ecmact3Migration/comparison-report.html` (widgets: 0 differences in parity, isolation, S05, S06); README and `docs/architecture.md` describe the 3.x structure. Sizes (`gzip -9`): `widget.js` 19,833 to 23,544, configurator chunk 25,635 to 29,294.

F5 fixes: equal poll writes only the progress (tests in `widget.test.ts`, `pill-vinyl.test.ts`), shared `timingStyle`/`hides`/`hiddenWhenIdle` in `lib/common.ts`, `architecture.md` corrected, plan 1.2 (map of the 48 cases, remaining `computed(`).

Open questions: none.

Verified after the PR: Safari, Firefox, CORS of `i.scdn.co`, a real second load of `widget.js` (plan section 10). Owner steps: none left for this migration.

F0 done on 2026-12-06: `AGENTS.md` (with `CLAUDE.md` pointing to it) and the Obsidian page `em-spotify-widget`. Known limitation: ecmact#121. `.baseline.local/` (2.x build and captures) and `.compare.local/` are git-ignored; keep `.baseline.local/` until the review is done.

Risks: per-row `computed`s of lists stay subscribed until the widget leaves (limit of ecmact 3.1.1, D25; an issue in `ecmact` is the owner's choice); `cover-colors` depends on the CORS of `i.scdn.co`; the configurator page is exposed to page CSS (intended difference 7).

Decisions (do not reopen; full text in `docs/decisions.md`): D1-D25. D2/D3 one shadow root per widget; D4 raw attributes; D5 one branch, squash; D7 no size limit; D8/D14 `cover-colors` works, reads `thumbUrl`; D10/D19 values that change as custom properties; D18 rows keyed by `url#n`; D20 implementation uncommitted in the planning session; D24 intended differences 7 (configurator not held to S02/S05) and 8 (no ghost cover for an unchanged address).

Materials: `docs/plans/2026-12-06-ecmact-3-migration-spec.md`, `docs/plans/2026-12-06-ecmact-3-migration-plan.md`, `docs/decisions.md`, comparison report above.
