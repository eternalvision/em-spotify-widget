# Handoff: migration to ecmact 3.1.1 (2026-12-06)

State: F4 done and the accepted F5 findings fixed (D25), branch `feature/1-ecmact-3-migration`, issue #1, PR open. `CI=true npm run check` green (267 tests), `npm run build` green. Plan is 1.2 with every AC ticked and its evidence. Next: the owner steps below.

Done: ecmact 2.6.1 to 3.1.1 in `packages/widget`; fixtures and comparison tools in `packages/widget/fixtures` (`npm run fixtures | capture | compare`); contract test and snapshot; browser comparison with `docs/sessions/06122026-Ecmact3Migration/comparison-report.html` (widgets: 0 differences in parity, isolation, S05, S06); README and `docs/architecture.md` describe the 3.x structure. Sizes (`gzip -9`): `widget.js` 19,833 to 23,544, configurator chunk 25,635 to 29,294.

F5 fixes: equal poll writes only the progress (tests in `widget.test.ts`, `pill-vinyl.test.ts`), shared `timingStyle`/`hides`/`hiddenWhenIdle` in `lib/common.ts`, `architecture.md` corrected, plan 1.2 (map of the 48 cases, remaining `computed(`).

Open questions: none.

Owner steps: review and squash merge the PR (PR title only, squash, D5); check Safari by hand; check the CORS header of `i.scdn.co` for `cover-colors`; deploy is manual (`docs/deployment.md`).

F0 done on 2026-12-06: `AGENTS.md` (with `CLAUDE.md` pointing to it) and the Obsidian page `em-spotify-widget`. Known limitation: ecmact#121. `.baseline.local/` (2.x build and captures) and `.compare.local/` are git-ignored; keep `.baseline.local/` until the review is done.

Risks: Safari and Firefox not checked; the `takenName` path of a real second load of `widget.js` is not verified; per-row `computed`s of lists stay subscribed until the widget leaves (limit of ecmact 3.1.1, D25; an issue in `ecmact` is the owner's choice); `cover-colors` depends on the CORS of `i.scdn.co`; the configurator page is exposed to page CSS (intended difference 7).

Decisions (do not reopen; full text in `docs/decisions.md`): D1-D25. D2/D3 one shadow root per widget; D4 raw attributes; D5 one branch, squash; D7 no size limit; D8/D14 `cover-colors` works, reads `thumbUrl`; D10/D19 values that change as custom properties; D18 rows keyed by `url#n`; D20 implementation uncommitted in the planning session; D24 intended differences 7 (configurator not held to S02/S05) and 8 (no ghost cover for an unchanged address).

Materials: `docs/plans/2026-12-06-ecmact-3-migration-spec.md`, `docs/plans/2026-12-06-ecmact-3-migration-plan.md`, `docs/decisions.md`, comparison report above.
