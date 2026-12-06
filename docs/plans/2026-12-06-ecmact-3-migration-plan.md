# Plan: migration of the front end to ecmact 3.1.1

| Field         | Value                                                                                                                                                                 |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Version       | 1.2                                                                                                                                                                   |
| State         | approved                                                                                                                                                              |
| Approval      | approved on 2026-12-06 by the main session under the owner's delegation (D11)                                                                                         |
| Date          | 2026-12-06                                                                                                                                                            |
| Specification | `docs/plans/2026-12-06-ecmact-3-migration-spec.md`, version 1.4 (header: approval by the main session under the owner's delegation, D11)                              |
| Tracker       | GitHub Issues of `eternalvision/em-spotify-widget`: one issue for the whole migration (D16): #1                                                                       |
| Branch        | `feature/1-ecmact-3-migration` (local, from `main`) until the issue exists; then `feature/1-ecmact-3-migration`                                                       |
| Decisions     | `docs/decisions.md` D1-D25                                                                                                                                            |
| Materials     | `docs/sessions/06122026-Ecmact3Migration/dom-and-module-map.html` (W01, W02)                                                                                          |
| Written on    | Fable 5.2 (`claude-fable-5-2`), versions 1.0 and 1.1; 1.2 by `sdd-implementer` (Sonnet 5.5)                                                                           |
| Review        | Version 1.0 was reviewed by `sdd-reviewer` (Opus 5.5) on 2026-12-06: 14 findings, all accepted and applied in 1.1 (section 9). The final review (F5) is in section 10 |

The specification says why and what; this plan says how, in which order and how each step is verified. No code is written in this phase. Facts about the library come from the `ecmact` repository at tag `v3.1.1`; what could not be checked is in section 8.

## 1. Overview and order of delivery

One branch, one pull request, merged as a squash (D5). Each user story is one commit on the branch, in this order. The order is fixed by two facts: the 2.x build is gone once the dependency changes, so the baseline is captured first; and after the change every file that is not migrated yet fails the type check, so the files that everything imports go first.

| Phase           | Story                 | What                                                                                 | Estimate | Depends on  | `npm run check` after it   |
| --------------- | --------------------- | ------------------------------------------------------------------------------------ | -------- | ----------- | -------------------------- |
| P1 Baseline     | US1.1                 | Fixture pages, comparison tools, contract snapshot and the capture of the 2.x build  | M        | -           | green (still 2.6.1)        |
| P2 Widgets      | US2.1                 | Dependency `^3.1.1`, the entry, the attribute adapter, the builder type, host styles | M        | US1.1       | red by design until US3.1  |
| P2 Widgets      | US2.2                 | Shared `lib`: store, poller, now playing state, cover accent, lifetime helper        | M        | US2.1       | red                        |
| -               | **Checkpoint review** | `sdd-reviewer` on US2.1 and US2.2, the foundation everything else stands on (D17)    | -        | US2.2       | -                          |
| P2 Widgets      | US2.3                 | Now playing card                                                                     | L        | checkpoint  | red                        |
| P2 Widgets      | US2.4                 | Vinyl and pill                                                                       | M        | US2.3       | red                        |
| P2 Widgets      | US2.5                 | The five list widgets                                                                | M        | checkpoint  | red                        |
| P2 Widgets      | US2.6                 | Profile card                                                                         | S        | US2.5       | red                        |
| P3 Configurator | US3.1                 | Configurator page and its controls; the last source files                            | L        | US2.3-US2.6 | **green, first full gate** |
| P4 Verification | US4.1                 | Browser comparison of both builds, hostile page, sizes                               | M        | US3.1       | green                      |
| P4 Verification | US4.2                 | README, architecture, handoff                                                        | S        | US4.1       | green                      |

Then F5: the review of the whole branch by `sdd-reviewer`, fixes of the accepted findings, the pull request and the squash merge.

## 2. Common rules

**Branch and commits.**

- All work happens on `feature/1-ecmact-3-migration` in the main checkout. No worktrees.
- One story is one commit; a fix found later is a further commit. Commit, push and the pull request are made only when the owner asks (global rule, D11). Each story names its proposed subject: Conventional Commits, English, one line, lowercase, no body, no AI attribution.
- The pull request has a title only and is merged as a squash; `main` gets one commit (M04).

**Gates.**

- US1.1, US3.1, US4.1 and US4.2 end with a green `npm run check` (type check of all workspaces, ESLint, Prettier, all Vitest suites) and a green `npm run build`.
- US2.1 to US2.6 cannot have a green `npm run check`: the files of later stories still use 2.x forms. Their gate is narrower and is the same for each of them:
  1. `npx tsc -p packages/widget` reports no error in any file of the stories finished so far (the output is filtered by path; the list of files is in the story). `npx tsc -p packages/widget/fixtures` is run on its own and is green: inside the `typecheck` script it would never run while the first `tsc` is red.
  2. `npx vitest run <the test files of the story>` is green, and the cases of `test/contract.test.ts` for the widgets migrated so far are green. The contract test runs with `CI=true`, so that Vitest fails on a snapshot that is missing or different instead of writing it.
  3. `npx eslint <files of the story>` and `npx prettier --check <files of the story>` are green.
- No rule is switched off and no `any`, `@ts-expect-error` or `eslint-disable` is added (T04).
- Tests are quiet: a run prints no `ecmact:` warning (T05). The library logs each distinct warning once per module lifetime, so a test that proves the absence of a warning uses data that no earlier test used (for the duplicate key warning: keys that are unique to that test); otherwise an earlier test hides the warning.

**Tests.** Tests first where it is possible: the new cases of a story are written before its source changes and are shown red once. A case counts as verified only with evidence: it fails when the behaviour is broken on purpose (T03). Tests run with quiet output.

**Reviews (D17).** Two reviews by `sdd-reviewer` (Opus), in a session or subagent that did not write the code: a checkpoint after US2.2 on the diff of US2.1 and US2.2 against the commit of US1.1, and the full F5 review of the branch against `main` at the end. The accepted findings of the checkpoint are fixed before US2.3 starts. The reviewer gets the story texts and the diff range, not the implementer's own assessment.

**Stop and report.** The implementer stops and reports instead of choosing when a step needs something this plan and D1-D19 do not cover: a new dependency, a change in `packages/shared` or `packages/worker`, a change of the embedder contract, a parity deviation that cannot be removed, a requirement that cannot be met as written.

**Sessions and models.** F4 runs in a new session, started on Sonnet (`sdd-implementer`), which begins with `docs/handoff.md` and this plan. The stories run one after another in one working tree; no two agents build or test at the same time. After two failed attempts a task goes one tier up. Every report names the model it ran on.

**Scope fences.** `packages/shared` and `packages/worker` are not changed (E08). `test/configurator/snippets.test.ts` is not changed (C04). The snapshot of `test/contract.test.ts` is written once, in US1.1, and never updated afterwards.

**Processes.** The implementer starts only its own processes and stops them by PID: the fixture server on port 5190 and, for one check of US4.1, the mock Worker on port 8790, the latter only if that port is free. It never starts, stops or restarts a server of the owner; if a port is taken, it asks.

## 3. Design fixed by this plan

These are the mechanisms the stories share. Each is inside D1-D19; where the plan chose a detail, it says so.

### 3.1 Attributes (D4)

`src/lib/props.ts` exports the `attributes` object for `defineWidget` (the 22 names as keys, each with the default `''`; kebab-case keys are observed under the same name) and one adapter that turns the widget context into a reader `(name) => string | null`: it reads the 3.x prop, which makes the calling reactive function follow the attribute, and returns `host.getAttribute(name)`. A second reader without the prop read replaces today's `props.x.peek()`. The old type `Props` (a record of signals) is removed in US2.1 and the type of a builder becomes "host and readers in, children out"; from then on a file that still reads `props.x.value` fails the type check in itself, not in the files that are already done. `parseOptions` receives the reader as it does today.

### 3.2 Lifetime of what a widget starts

One pattern for every widget: a small helper in `src/lib/common.ts` (working name `whileConnected(start)`) that creates an `effect` whose body calls `start` inside `untracked` and returns the stop function that `start` gave. The effect is owned by the widget and is stopped when the host leaves the page, which runs the stop function.

Rules:

- `whileConnected` is called only at the top level of a builder, while `render` runs. An effect created later, in a callback, a timer or another effect's run, is not owned by the widget and would never stop.
- Work that belongs to one track (reading the cover, the timer of the track change) lives in an effect that follows the track and is cleaned by the function that this effect returns, which runs before the next track and when the widget leaves.
- The body of `whileConnected` is untracked, so a signal read while starting (for example `api` in the first request) does not restart the resource. The one resource that must restart on a change, the poller of a list when its query changes, reads that signal on purpose in its own effect, as today.

### 3.3 Values that change without end (D10, D19)

In the three now playing widgets the colors `accent`, `bars` and `progress` and the address of the backdrop image no longer appear in a style text. The root part of the widget (card, capsule, sleeve) sets them through its `style` prop as internal custom properties, `--_accent`, `--_bars`, `--_progress`, and the backdrop sets `--_cover`. The templates read the public property first and the internal one as its fallback, for example `var(--widget-accent, var(--_accent))`, so E06 holds. The cover color is never written to a `--widget-*` property and never to the host. The names are a choice of this plan; they are internal and not part of the contract.

The same holds for the color field of the configurator (D19): `$color` of `Swatch` and `Preset` (`src/configurator/controls/color-field.ts` lines 35, 65, 117) takes any color a user types, so it becomes a custom property set through `style`, and the template reads it with `var(...)`.

The list widgets and the profile keep their colors in the theme: their palette never follows a track, so their set of rules is finite.

### 3.4 Cover accent (D8, D14)

The accent is read from `track.thumbUrl ?? track.coverUrl`, the same order as the Worker uses for `/card.svg`. `coverAccent` always settles: with the color, or with `null` on any failure. A result that arrives after the track changed or after the widget left is ignored.

### 3.5 Stable rows (D18)

`each` keeps a node only for the same item object, so the list keeps one row object per key for as long as the key is in the list.

- **Key.** Chosen in the widget, not taken from `packages/shared`: the `url` of the row plus its occurrence number in the list, `<url>#<n>` for the n-th row with that address. It is unique, so `each` never warns, and it does not contain text that changes with time.
- **Row object.** Created when a key appears, reused while it stays, dropped when it leaves. It is what `each` receives, and `by` returns its key.
- **Mutable fields.** What can change for the same key is not part of the identity: the rank, the meta text (the age in `<spotify-recent>`, the size of a playlist), and `link`. They are signals inside the row (one per field or one for the current model, the implementer picks) and the markup of the row reads them, so they are updated in place on the same nodes. Any other field that differs for the same key is updated the same way.

This makes V04 reachable for all five lists without touching `packages/shared`, and replaces the limit that version 1.0 of this plan accepted for `<spotify-recent>`.

### 3.6 Configurator controls (D15)

No `em` component. The select and the color field create an `effect` when they are built; it reads the `open` signal of the control, adds the `pointerdown` listener to `document` only while the control is open and returns the function that removes it. With all controls closed there is no listener on `document` at all. The text field creates its value effect in `ref`. `effect` with a returned cleanup is public API of 3.1.1 and needs no host and no hook.

### 3.7 Fixtures and comparison (D9)

- `packages/widget/fixtures/` is committed: the fixture pages (`scenarios.html`, `configurator.html`), the stub of the API with the frozen clock and an answer for `matchMedia`, the collector, the three hostile stylesheets H1, H2, H3, a sample cover, and two Node scripts, `capture.ts` (drives `shuriken browser goto`, `resize`, `eval`, `screenshot`, `logs`) and `compare.ts`. Sample data is marked as sample. The folder is TypeScript with its own `tsconfig.json`, added to the `typecheck` script of the package, as `packages/worker/scripts` is: ESLint in this repository is type-aware for every file it finds.
- **Ignored folders.** `.baseline.local/` is the archive of 2.x: the build (`2x/`), the tarball of `npm pack ecmact@2.6.1`, a note with the commit the build was made from, the captures, the screenshots and the recordings. `.compare.local/` is the folder the fixture server serves and the place of the 3.x results: `capture.ts` copies `.baseline.local/2x` into `.compare.local/2x/` and the current `packages/widget/dist` into `.compare.local/3x/` before a run. Git ignores both through the pattern `*.local`. ESLint does not read `.gitignore`, so `eslint.config.ts` gets `'**/*.local'` in its `globalIgnores`, next to `**/dist`; this hides build output from the lint and switches no rule off.
- **Server.** Vite, which the package already has, from a config in the fixtures folder on port 5190, with `.compare.local/` as its one public folder, so both builds are under `/2x/` and `/3x/`. No new dependency.
- **Page.** It takes its build, its stylesheet blocks and its scenario from the query. It installs the stub first and loads the `widget.js` of the chosen build after or before the elements (V08).
- **Collector.** It pauses every animation at time 0 (document and every widget shadow root), then reads, for the host and every part, the box and the computed properties: the 20 of section 7.3 of the specification plus `font-style`, `text-transform` and `text-align`, which the inherited rule H3 sets and S05 has to see. Every capture carries a hash of the collector, the stub and the stylesheets; `compare` refuses two captures with different hashes.
- **Reach of the fixture server.** It does not serve the Worker routes. In G3 the iframe of `/embed` and the image of `/card.svg` have no content there; G3 compares the page and the boxes of these two elements, not what they show. `/embed` itself is checked against the mock Worker in US4.1.
- The baseline `data-part` lists (E07) are a Vitest snapshot of `test/contract.test.ts`, committed.
- The result of the comparison is one page, `docs/sessions/06122026-Ecmact3Migration/comparison-report.html`: per scenario the verdict, the largest difference and the names of the two screenshots. The screenshots themselves stay in the ignored folders and are shown to the owner in the session.

## 4. User stories

### P1 - Baseline

#### US1.1 Baseline of the 2.x build, fixtures and comparison tools

As the implementer and the reviewer I want the behaviour of the 2.x build captured before the dependency changes, so that parity can be measured after 2.x is gone from the tree.

- **Affected parts.** New: `packages/widget/fixtures/**` (3.7), `packages/widget/test/contract.test.ts` and its snapshot. Changed: `packages/widget/package.json` (the `typecheck` script also checks `fixtures`), `eslint.config.ts` (`'**/*.local'` in `globalIgnores`). Not committed: `.baseline.local/`, `.compare.local/`.
- **Steps.** Build with 2.6.1 and copy `packages/widget/dist` to `.baseline.local/2x/`; save the tarball of `ecmact@2.6.1` and the commit hash next to it. Write the contract test with the walk of `test/deep.ts` and let it write its snapshot. Capture every scenario of section 7.3 of the specification except N8 on the clean page and on the hostile page with H1 + H2 + H3 (the reference for S05). Record what only exists while 2.x is here: the track change and the behaviour of list rows between polls.
- **Acceptance criteria.**
  - [x] AC-01 `.baseline.local/` holds the 2.x build, the tarball `ecmact-2.6.1.tgz` and the commit hash of the build; git does not see the folder; the sizes of `widget.js` and of the configurator chunk equal the baseline of P01 (58,704 / 19,833 bytes and 78,489 / 25,635 bytes) or the difference is reported. **Evidence: `.baseline.local/` exists and is git-ignored; sizes in report section 5 (58,704 / 19,833 and 78,489 / 25,635).**
  - [x] AC-02 `test/contract.test.ts` passes on 2.6.1; its snapshot holds, per widget and scenario (N1-N6, V1-V2, P1-P3, L1-L7, F1-F2), the `data-part` values in document order, and for the card the four `data-*` attributes. **Evidence: `test/contract.test.ts` "data-part contract" (one case per scenario) and `test/__snapshots__/`.**
  - [x] AC-03 For every scenario the baseline capture has a JSON file (box of the host, boxes of the parts relative to the content box of the host, the 23 computed properties, the hash of the collector) and a screenshot, for the clean page and for H1 + H2 + H3; G1-G3 for the configurator. **Evidence: report sections 1 and 3 (21 widget scenarios + G1-G3 with 2.x JSON and screenshots, one collector hash).**
  - [x] AC-04 The track change of the card on 2.x is recorded as a filmstrip: screenshots at fixed animation times (0, 150, 300, 520 and 650 ms, set on the paused animations), and, with reduced motion answered by the stub, the fact that no animation exists (V07). **Evidence: report section 4, AC-09 (filmstrip; 0 animations with reduced motion).**
  - [x] AC-05 What 2.6.1 does with list rows between two polls with an equal answer (same nodes or new ones, for a row and its image) is measured once in the browser and written into `.baseline.local/` and the report. **Evidence: report section 4, "V04 rows between polls" (2.x: rows 5/5, images 0/5).**
  - [x] AC-06 Edge case, determinism: capturing the same scenario twice on the 2.x build gives captures that `compare` reports as equal, for one playing card, the vinyl and one list. This proves the frozen clock and the paused animations. **Evidence: report section 1, "Determinism" row (0 differences).**
  - [x] AC-07 Error case: `compare` ends with a non-zero code and names the scenario, the part and the property when one value of a capture is changed by hand, when a scenario is missing on one side, and when the two captures carry different collector hashes. **Evidence: `fixtures/compare.test.ts` "names the scenario, the part and the property of a changed value", "reports a part that exists on one side only", "refuses captures made with different collectors", "reports a scenario that is missing on one side".**
  - [x] AC-08 `npm run check` and `npm run build` are green with the new files, still on 2.6.1, also with the two ignored folders present (ESLint does not read them). **Evidence: `CI=true npm run check` and `npm run build` green with both ignored folders present (F5 gate, 267 tests).**
- **Tests.** The contract test (unit). AC-04 to AC-07 are run by hand and shown in the report.
- **Estimate.** M. **Depends on.** Nothing; it must be the first commit.
- **Requirements.** E07, S05, V01-V05, V07, C01, P01 (baseline side), T02.
- **Proposed commit.** `test: capture the 2.x baseline and add fixture pages for the build comparison`

### P2 - Widgets on 3.1.1

#### US2.1 Dependency, entry and the attribute adapter

As an embedder I want the same nine elements with the same attributes, so that my page needs no change.

- **Affected parts.** `packages/widget/package.json`, `package-lock.json`, `src/widget.ts`, `src/lib/props.ts`, `src/lib/common.ts`; new `test/props.test.ts`; the cases for E01 and E02 in `test/contract.test.ts`.
- **Description.** `ecmact` becomes `^3.1.1` (D12). `defineWidget` gets the object of attributes; `render` returns what the builder returns; `configure({ styles })` is removed. The adapter of 3.1 replaces the signal props; the old `Props` type is removed and the builder type is fixed (3.1). `createCommon` reads through the adapter and keeps the five host styles in `host.style`.
- **Acceptance criteria.**
  - [x] AC-01 `npm ls ecmact` shows exactly one entry, 3.1.1; `package.json` declares `^3.1.1`. **Evidence: `npm ls ecmact` one entry 3.1.1; `package.json` `^3.1.1`.**
  - [x] AC-02 After the entry is imported, `customElements.get(tag)` is defined for all nine values of `widgetTags`, and `observedAttributes` of each class is exactly the 21 names of `attributeNames` plus `api`. **Evidence: `test/props.test.ts` "defines all nine elements", "observes exactly the attributes of the contract plus api".**
  - [x] AC-03 The reader returns `null` for an absent attribute, `''` for an empty one and the text otherwise; a `computed` that uses it runs again after `setAttribute` and after `removeAttribute`. **Evidence: `test/props.test.ts` "tells an absent attribute from an empty one", "runs a computed again after set, change and remove".**
  - [x] AC-04 Edge case: `api=""` stays `''` and is not turned into `null`, so the endpoint is built as today; the reader without the prop read does not make its caller follow the attribute. **Evidence: `test/props.test.ts` "keeps api=\"\" as an empty string ...", "does not make the caller follow the attribute when it peeks".**
  - [x] AC-05 No `configure(` call is left in `packages/widget/src`. **Evidence: no `configure(` in `packages/widget/src` (search at F5).**
  - [x] AC-06 The old `Props` type no longer exists; the type check reports no error in `src/widget.ts`, `src/lib/props.ts` and `src/lib/common.ts`, and every remaining error is inside a file of a later story. **Evidence: `npm run typecheck` green (no `Props` type left).**
- **Tests.** Unit: `test/props.test.ts` with a widget defined in the test from the same `attributes` and adapter; the E01 and E02 cases.
- **Estimate.** M. **Depends on.** US1.1.
- **Requirements.** M01, E01, E02, E03, E04, S04, S06, T03.
- **Proposed commit.** `feat: move the widget entry and its attributes to ecmact 3`

#### US2.2 Shared lib: store, poller, now playing state, cover accent

As a widget I want my data and timers to start and stop with me, so that nothing runs after I left the page.

- **Affected parts.** `src/lib/player.ts`, `src/lib/now-playing.ts`, `src/lib/poller.ts`, `src/lib/cover-color.ts`, `src/lib/common.ts` (the helper of 3.2), `src/lib/live.ts` only if a signature requires it; new `test/lib.test.ts`.
- **Description.** `createStore(initial, actions)` with `store.receive(...)` and `store.snapshot`. The poller reads `await client.get(...).data`. `coverAccent` builds a real canvas and image (3.4). The accent source is `thumbUrl ?? coverUrl` (D14).
- **Acceptance criteria.**
  - [x] AC-01 The store: `receive` replaces `snapshot`; `src/lib` has no `select(` and no `getState(`. **Evidence: `test/lib.test.ts` "the player store"; no `select(` or `getState(` in `src` (search at F5).**
  - [x] AC-02 The poller asks every `refresh` seconds, never while `document.hidden`, once at once when the tab is shown again, and never has two requests in flight; a request is given 5 s and one retry. **Evidence: `test/lib.test.ts` "startPolling": "asks at once and then every interval", "does not ask while the tab is hidden ...", "never has two requests in flight", "gives a request 5 s and one retry ...".**
  - [x] AC-03 The stop function of the poller clears the timer, aborts the request in flight and removes the `visibilitychange` listener. **Evidence: `test/lib.test.ts` "clears the timer, aborts the request and removes the listener when stopped".**
  - [x] AC-04 `coverAccent` settles with the result of `accentOfPixels` when the image loads and the canvas can be read. **Evidence: `test/lib.test.ts` "settles with the accent of the pixels when the image loads".**
  - [x] AC-05 Error case: `coverAccent` settles with `null`, without an uncaught error and without hanging, when the image fails to load, when the canvas has no 2D context and when reading the pixels throws (a cover without CORS). **Evidence: `test/lib.test.ts` "settles with null when the image fails to load / the canvas has no 2d context / reading the pixels throws".**
  - [x] AC-06 The accent source is the small image when the track has one, the cover when it has not, and nothing when it has neither. **Evidence: `test/lib.test.ts` "takes the small image first, then the cover, then nothing".**
  - [x] AC-07 Edge case: an accent that arrives after the track changed or after the stop is ignored. **Evidence: `test/lib.test.ts` "ignores an accent that arrives after the track changed", "... after the widget left".**
  - [x] AC-08 A resource started through `whileConnected` stops when its owner is disposed, and a signal read while it starts does not start it again. **Evidence: `test/lib.test.ts` "whileConnected": "stops what it started when the widget leaves, and does not restart on a signal it reads".**
  - [x] AC-09 The report lists every `computed(` left in `src/lib/**` with its reason from section 7.5 of the specification. **Evidence: list of remaining `computed(` in section 11 of this plan.**
  - [x] AC-10 The type check reports no error in `src/lib/**`. **Evidence: `npm run typecheck` green.**
- **Tests.** Unit with fake timers, a stubbed `fetch`, a stubbed `document.hidden`, a stubbed image and canvas.
- **Estimate.** M. **Depends on.** US2.1.
- **Requirements.** V06, V09, B01, M02, M05, T03.
- **Proposed commit.** `feat: move the shared widget state, polling and cover accent to ecmact 3`

**Checkpoint review (D17).** After US2.2 `sdd-reviewer` reviews US2.1 and US2.2. US2.3 and US2.5 start after its accepted findings are fixed.

#### US2.3 Now playing card

As a visitor I want the now playing card to look and move as before, so that the page I know does not change.

- **Affected parts.** `src/card/parts.ts`, `src/card/card.ts`, `test/widget.test.ts`, the card cases of `test/contract.test.ts`.
- **Description.** Children as arguments; derived text and attributes as functions; `computed` only where section 7.5 of the specification keeps it. The work of `mounted` moves into `render` through `whileConnected` (3.2). Track values become custom properties (3.3). The templates are checked for the descendant selector of R9 (`svg` in `Logo`).
- **Acceptance criteria.**
  - [x] AC-01 The 11 cases of `widget.test.ts` pass with the same meaning, querying `host.shadowRoot` directly. **Evidence: `test/widget.test.ts` "<spotify-widget>" (11 cases, `host.shadowRoot` queried directly).**
  - [x] AC-02 The `data-part` lists of N1-N6 equal the snapshot of US1.1, and the snapshot file is unchanged. **Evidence: `test/contract.test.ts` N1-N6 against the unchanged snapshot (`git status` shows the snapshot only as new on this branch).**
  - [x] AC-03 Inside `host.shadowRoot` no element has a `shadowRoot` and none has a hyphen in its name. **Evidence: `test/widget.test.ts` "has no shadow root and no custom element inside the shadow root of the widget (AC-03)".**
  - [x] AC-04 `document.adoptedStyleSheets`, `document.styleSheets` and the `<style>` elements of `<head>` are the same before and after a card is put into the page. **Evidence: `test/widget.test.ts` "leaves the style sheets and the head of the page as they were (AC-04)".**
  - [x] AC-05 `host.style` carries `display: block`, the width of the option, `max-width: 100%`, `opacity` and `transition`. **Evidence: `test/widget.test.ts` "puts the styles of the host on the host (AC-05)"; `test/props.test.ts` "keeps the five host styles inline on the host".**
  - [x] AC-06 Setting, changing and removing an attribute on a card in the page is reflected at each step. **Evidence: `test/widget.test.ts` "follows an attribute that is set, changed and removed (AC-06)".**
  - [x] AC-07 Absent and empty (E03): without `cover-blur` the card has `data-blur="false"`, with an empty `cover-blur` it has `"true"`, with `cover-blur="false"` it has `"false"`; without `link` and with an empty `link` the card links to the track, with `link="false"` it does not. **Evidence: `test/widget.test.ts` "tells an absent attribute from an empty one (AC-07)".**
  - [x] AC-08 The card has 40 bars with the timings of the track; the frame loop lights the played bars and moves the elapsed time and the listening bar; a new track id runs the track change (the rows and the backdrop are animated), and with reduced motion it creates no animation. **Evidence: `test/widget.test.ts` "gives each of the 40 bars the timings of the track", "moves the elapsed time, the listening bar and the lit bars with the frame loop", "runs the track change when the id changes ...", "creates no animation with reduced motion".**
  - [x] AC-09 Edge case, first paint: in the same task as `append`, every styled element of the card has its class, the rule of that class is in the shadow root, and no rule there contains `undefined`. **Evidence: `test/widget.test.ts` "gives every styled element its class and its rule in the task of append (AC-09)" (class token taken as the `ruleOf` helpers do, F5 fix B).**
  - [x] AC-10 With `cover-colors` and a readable small image the accent of the card is the result of `accentOfPixels`; it follows a second track; it returns to the theme when the option is removed; an `accent` attribute wins over it. **Evidence: `test/widget.test.ts` "reads the accent of the small image, follows a second track and goes back to the theme", "lets an accent attribute win over the cover".**
  - [x] AC-11 Public before internal (E06): the color from the cover is written only to `--_accent`, `--_bars` and `--_progress` on the root part, never to a `--widget-*` property and never to the host; with `--widget-accent` set on the host, the computed accent of the dot is the public one. If happy-dom does not resolve a custom property across the shadow boundary, the second half is measured in US4.1 (AC-08 there) and the report says so. **Evidence: `test/widget.test.ts` "writes the colors of the cover only to the custom properties of the card", "reads the public custom property before the internal one"; browser: report section 4, AC-08.**
  - [x] AC-12 After 50 track changes with `cover-blur` and `cover-colors`, each with another image and another accent, the number of rules in the shadow root equals the number after the second track. **Evidence: `test/widget.test.ts` "keeps the number of rules while tracks change (AC-12)"; browser: report section 4, AC-10 (32 / 32 / 32).**
  - [x] AC-13 After `remove()` and one microtask there is no further `fetch`, the frame loop is cancelled, the `visibilitychange` listener is gone and the timer of the track change is cleared. **Evidence: `test/widget.test.ts` "stops everything when the card leaves (AC-13)".**
  - [x] AC-14 Edge case, work of several tracks: after three track changes and then `remove()`, the counters of pending timers, of frame requests and of requests in flight are all zero, and a cover that settles afterwards changes nothing. **Evidence: `test/widget.test.ts` "leaves no timer, frame or request after three tracks and a removal (AC-14)".**
  - [x] AC-15 A card that is put back is transparent until the answer, then fades in, and has exactly one poller and one frame loop. **Evidence: `test/widget.test.ts` "starts clean when the card is put back (AC-15)".**
  - [x] AC-16 A card moved to another parent in one task keeps the same part nodes and makes no extra request. **Evidence: `test/widget.test.ts` "keeps the nodes and asks nothing when the card is moved in one task (AC-16)".**
  - [x] AC-17 Two cards with different `theme` and `api` are independent. **Evidence: `test/widget.test.ts` "keeps two cards apart (AC-17)".**
  - [x] AC-18 Error case: a second evaluation of the entry as a fresh module throws an error whose message contains "already defined", and the first card still renders. **Evidence: `test/widget.test.ts` "refuses a second evaluation of the entry and keeps the first card (AC-18)". Not verified: a real second load of the built `widget.js` (the `takenName` path of B05); owner check.**
  - [x] AC-19 Error case: an unknown `theme`, a `width` outside its limits, unknown parts in `hide` and a failing `fetch` give the default look or the idle card, and nothing reaches `window.onerror` or `unhandledrejection`. **Evidence: `test/widget.test.ts` "falls back to the default look and the idle card without an error (AC-19)".**
  - [x] AC-20 Edge case: changing `api` does not cause an immediate extra request; the next poll goes to the new address. **Evidence: `test/widget.test.ts` "asks the new address at the next poll after the api changes (AC-20)".**
  - [x] AC-21 The report lists every `computed(` left in `src/card/card.ts` with its reason from section 7.5. **Evidence: list of remaining `computed(` in section 11 of this plan.**
- **Tests.** Unit, in `widget.test.ts` and the contract test. If happy-dom cannot expose the rules of an adopted stylesheet, AC-09 and AC-12 are measured in the browser in US4.1 and the report says so.
- **Estimate.** L. **Depends on.** US2.2 and the checkpoint review.
- **Requirements.** V01, V07, V08, V09, E03, E04, E06, E07, E09, S01, S03, S06, B01, B02, B03, B04, B05, P02, T01, T03, M02, M05.
- **Proposed commit.** `feat: move the now playing card to ecmact 3`

#### US2.4 Vinyl and pill

As a visitor I want the vinyl and the pill to look and move as before.

- **Affected parts.** `src/vinyl/vinyl.ts`, `src/pill/pill.ts`, `test/pill-vinyl.test.ts`, their cases of the contract test.
- **Description.** Same forms as the card, without the frame loop; both use the parts and the custom properties of the card.
- **Acceptance criteria.**
  - [x] AC-01 The 5 cases of `pill-vinyl.test.ts` pass, querying `host.shadowRoot` directly. **Evidence: `test/pill-vinyl.test.ts` pill (3 cases) and vinyl (2 cases) with `host.shadowRoot`.**
  - [x] AC-02 The `data-part` lists of V1-V2 and P1-P3 equal the snapshot; no nested shadow root or custom element inside either widget. **Evidence: `test/contract.test.ts` V1-V2, P1-P3; `test/pill-vinyl.test.ts` "has no shadow root and no custom element inside its shadow root (AC-02)".**
  - [x] AC-03 The record follows the state as today: it turns while playing, its animation is paused while paused, and it has none while idle. The pill has 9 meter bars with the timings of the track, moving only while playing. **Evidence: `test/pill-vinyl.test.ts` "turns the record while playing, pauses it while paused and has none while idle", "gives the meter 9 bars with the timings of the track, moving only while playing".**
  - [x] AC-04 Edge case, absent and empty: the pill without `radius` is fully round (999), with `radius="8"` it has 8, and with an empty `radius` it has what `parseOptions` gives for `''`, as today. **Evidence: `test/pill-vinyl.test.ts` "is fully round without a radius and takes the radius that is given", "follows a radius that is set and removed".**
  - [x] AC-05 `cover-colors` gives both widgets the accent of the small image, and the theme when the image cannot be read (error case). **Evidence: `test/pill-vinyl.test.ts` "the colors from the cover": "takes the accent of the small image as custom properties, the theme when it cannot be read".**
  - [x] AC-06 Rule count (P02): for the vinyl and for the pill, after 50 track changes with `cover-colors`, each with another accent, the number of rules in the shadow root equals the number after the second track. **Evidence: `test/pill-vinyl.test.ts` "keeps the number of rules while tracks change"; browser: report section 4, AC-10 (vinyl 20 / 20, pill 15 / 15).**
  - [x] AC-07 After `remove()` and one microtask, for each of the two widgets, the counters of `fetch` calls, of frame requests and of pending timers stop growing and no effect runs again; a returned widget has exactly one poller. **Evidence: `test/pill-vinyl.test.ts` "what it starts": "stops everything when it leaves and starts clean when it returns".**
  - [x] AC-08 The report lists every `computed(` left in the two files with its reason. **Evidence: list of remaining `computed(` in section 11 of this plan.**
- **Tests.** Unit, with counters around `fetch`, `requestAnimationFrame` and `setTimeout`.
- **Estimate.** M. **Depends on.** US2.3.
- **Requirements.** V02, V03, V09, E03, E07, S01, B01, B02, P02, M02, M05, T03.
- **Proposed commit.** `feat: move the vinyl and the pill to ecmact 3`

#### US2.5 List widgets

As a visitor I want the lists to update without flicker, so that a refresh that brings nothing new changes nothing on the page.

- **Affected parts.** `src/lists/parts.ts`, `src/lists/list.ts`, `test/lists.test.ts`, their cases of the contract test.
- **Description.** Rows through `each` with one stable row object per key and mutable fields as signals (3.5, D18); the poller restarts when the query changes, as today. The `svg` selector of `Mark` is the second place of R9.
- **Acceptance criteria.**
  - [x] AC-01 The 10 list cases of `lists.test.ts` pass, querying `host.shadowRoot` directly. **Evidence: `test/lists.test.ts` "list widgets" (9 cases) and "agoOf"; the profile case is in `test/profile.test.ts`.**
  - [x] AC-02 The `data-part` lists of L1-L7 equal the snapshot; no nested shadow root or custom element inside. **Evidence: `test/contract.test.ts` L1-L7; `test/lists.test.ts` "has no shadow root and no custom element inside its shadow root".**
  - [x] AC-03 After a poll with an equal answer, every row element and its `<img>` are the same nodes as before, in each of the five lists. **Evidence: `test/lists.test.ts` "stable rows (V04)" `it.each(kinds)`; browser: report section 4, "V04 rows between polls" (5/5 rows, 5/5 images).**
  - [x] AC-04 Recently played: when the clock moves on and the same answer arrives, the age text of a row changes and the row and its `<img>` are the same nodes. When a new play arrives on top, one row is added and the others are the same nodes. **Evidence: `test/lists.test.ts` "recent: the age text changes in place when the clock moves on (AC-04)", "recent: a new play on top adds one row and keeps the others (AC-04)".**
  - [x] AC-05 Up next: when the first track has played and the queue moves up, one row is removed, the remaining rows are the same nodes and their order follows the data. **Evidence: `test/lists.test.ts` "queue: the rows after the first track that played are the same nodes (AC-05)".**
  - [x] AC-06 Top tracks and top artists: when an item is inserted or removed, exactly one row is added or removed, the other rows are the same nodes and their rank numbers change in place. **Evidence: `test/lists.test.ts` "<$tag>: an insert and a removal add and remove one row, the ranks change in place (AC-06)" for `spotify-top-tracks` and `spotify-top-artists`.**
  - [x] AC-07 Playlists: when the size of a playlist changes, its meta text changes on the same nodes. **Evidence: `test/lists.test.ts` "playlists: the meta text changes on the same nodes when the size changes (AC-07)".**
  - [x] AC-08 Switching `link` off and on changes `href` and the cursor on the same row nodes, and a click on a row is prevented while it is off. Changing `hide` or lowering `count` keeps the remaining row nodes. **Evidence: `test/lists.test.ts` "keeps the rows while the link is switched and `hide` or `count` change (AC-08)"; "prevents the click" in the same file.**
  - [x] AC-09 Edge case: a list with the same track twice renders both rows and keeps both across an equal poll, and the run prints no `duplicate key` warning. The test uses addresses that no other test uses, because the library logs a warning only once. **Evidence: `test/lists.test.ts` "renders and keeps both rows of a track that is in the list twice (AC-09)".**
  - [x] AC-10 Edge case: changing `range` on a top list empties the list, asks the new address at once and leaves one poller. **Evidence: `test/lists.test.ts` "the query and the poller (AC-10)": "empties the list, asks the new address at once and leaves one poller".**
  - [x] AC-11 Error case: an answer of 502 shows the "unavailable" text and no rows; an empty list shows the "empty" text; a later good answer shows the rows. **Evidence: `test/lists.test.ts` "errors and empty lists (AC-11)" (both cases).**
  - [x] AC-12 After `remove()` no request follows; a returned list has one poller. **Evidence: `test/lists.test.ts` "what a list starts (AC-12)".**
  - [x] AC-13 The report lists every `computed(` left in `src/lists/list.ts` with its reason. **Evidence: list of remaining `computed(` in section 11 of this plan.**
- **Tests.** Unit with fake timers and a fixed clock that the test moves.
- **Estimate.** M. **Depends on.** US2.2 and the checkpoint review.
- **Requirements.** V04, E07, S01, B01, B02, M02, M05, T03, T05.
- **Proposed commit.** `feat: move the list widgets to ecmact 3 with stable rows`

#### US2.6 Profile card

As a visitor I want the profile card to look as before.

- **Affected parts.** `src/lists/profile.ts`, the profile case of `test/lists.test.ts`, its cases of the contract test.
- **Acceptance criteria.**
  - [x] AC-01 The profile case passes; the `data-part` lists of F1-F2 equal the snapshot; no nested shadow root or custom element inside. **Evidence: `test/profile.test.ts` "shows the profile with a short follower count (AC-01)", "has no shadow root ... (AC-01)"; `test/contract.test.ts` F1-F2.**
  - [x] AC-02 The name, the short follower count, the picture and the link follow the answer and the options `lang`, `hide` and `link`. **Evidence: `test/profile.test.ts` "follows the options lang, hide and link (AC-02)", "prevents the click on the row while the link is off (AC-02)".**
  - [x] AC-03 Error case: an answer of 502 shows the "unavailable" text and no broken picture or empty link; after `remove()` no request follows. **Evidence: `test/profile.test.ts` "shows the unavailable text on an error, with no picture and no link (AC-03)", "recovers ...", "asks nothing after it leaves ... (AC-03)".**
  - [x] AC-04 The report lists every `computed(` left in `src/lists/profile.ts` with its reason. **Evidence: list of remaining `computed(` in section 11 of this plan.**
- **Tests.** Unit.
- **Estimate.** S. **Depends on.** US2.5 (shares `src/lists/parts.ts`).
- **Requirements.** V05, E07, S01, B01, M02, M05, T03.
- **Proposed commit.** `feat: move the profile card to ecmact 3`

### P3 - Configurator

#### US3.1 Configurator page and its controls

As the owner I want the configurator to work as before on the new library, so that picking a widget and copying its code does not change.

- **Affected parts.** `src/configurator/configurator.ts`, `src/configurator/parts.ts`, `src/configurator/state.ts` if needed, `src/configurator/controls/*.ts`, `test/configurator/configurator.test.ts`, `test/contract.test.ts` (direct queries), `test/deep.ts` (removed). Not changed: `snippets.ts`, `support.ts`, `snippets.test.ts`.
- **Description.** Children as arguments; the preview is a reactive child; `shadow: false` is removed; the listeners of the controls follow 3.6 (D15); the color of the swatch and of the presets is a custom property (D19). The `iframe` and `img` selectors of `Pane` are the third place of R9. With this story the last 2.x form leaves the package.
- **Acceptance criteria.**
  - [x] AC-01 The 13 cases of `configurator.test.ts` pass with the same meaning, querying `document`. **Evidence: `test/configurator/configurator.test.ts` "configurator" (13 cases).**
  - [x] AC-02 Neither `document` nor the `shadowRoot` of the preview widget contains an `input`, `select`, `textarea`, `button` or `option`. **Evidence: `test/configurator/configurator.test.ts` "uses no native form controls at all, in the page and in the preview widget (C02)".**
  - [x] AC-03 Exactly one preview widget exists; it follows every option at once and is replaced by the element of the newly picked widget. **Evidence: `test/configurator/configurator.test.ts` "shows exactly one preview widget that follows every option and is replaced by the next widget (C03)".**
  - [x] AC-04 The 8 cases of `snippets.test.ts` pass and the file is unchanged in the diff. **Evidence: `test/configurator/snippets.test.ts` (8 cases) unchanged against `main`.**
  - [x] AC-05 The select and the color field keep their roles and keys (arrows, Enter, Space, Escape); a `pointerdown` outside an open select or palette closes it; one inside does not. **Evidence: `test/configurator/configurator.test.ts` "controls": "opens the select with Enter and Space ...", "closes the select and the palette with Escape", "closes an open select or palette on a pointerdown outside, not on one inside (AC-05)".**
  - [x] AC-06 Edge case: right after the page is mounted, `document` has no `pointerdown` listener of a control; while one control is open it has exactly one; after opening and closing a control 20 times, and after closing with Escape, the number is the same as after the mount. **Evidence: `test/configurator/configurator.test.ts` "holds a document listener only while a control is open (C06, AC-06)".**
  - [x] AC-07 Edge case: typing into the text field does not rewrite its text (the caret stays), and a value set from outside appears in the field. **Evidence: `test/configurator/configurator.test.ts` "does not rewrite the text of the field while the user types, and shows a value from outside (AC-07)".**
  - [x] AC-08 Edge case (D19): typing 30 different colors into a color field does not change the number of style rules of the document; the swatch shows each color. **Evidence: `test/configurator/configurator.test.ts` "does not add a style rule for a color that is typed (D19, AC-08)".**
  - [x] AC-09 `test/deep.ts` is deleted and `packages/widget/test` contains no `deepAll`, `em-styled`, `data-styled` or `data-ecmact` and no selector for a class or an element whose name starts with `em-`; the snapshot of the contract test is unchanged. **Evidence: `test/deep.ts` deleted; no `deepAll`, `em-styled`, `data-styled`, `data-ecmact` in `packages/widget/test` (search at F5); the `em-` class check is gone (F5 fix B). `fixtures/collector.ts` keeps `deepAll` (D23).**
  - [x] AC-10 The searches of M02 find nothing in `packages/widget/src`; there is no `.select(`, no `getState(` and no `).data` after an `await` in parentheses; the report lists every remaining `computed(` of the configurator with its reason. **Evidence: no `configure(`, `.select(` or `getState(` in `src` (search at F5); list of remaining `computed(` in section 11 of this plan.**
  - [x] AC-11 `npm run check` is green, with at least 137 tests, and the run prints no `ecmact:` warning; `npm run build` is green on the head of the branch. Error case: nothing was switched off to get there (no `any`, `@ts-expect-error`, `eslint-disable` in the diff of the branch). **Evidence: `CI=true npm run check` green (267 tests, no `ecmact:` line) and `npm run build` green; no `any`, `@ts-expect-error`, `eslint-disable` in `src` or `test` (search at F5). Narrowed by D21(3) for the happy-dom iframe noise.**
  - [x] AC-12 The report maps each of the 48 old cases of the package to its new case. **Evidence: section 11 of this plan maps the 48 old cases.**
- **Tests.** Unit. Rules are counted through the stylesheets and `<style>` elements of the document, without naming a class or an attribute of the library.
- **Estimate.** L. **Depends on.** US2.3, US2.4, US2.5, US2.6.
- **Requirements.** C01, C02, C03, C04, C05, C06, T01, T02, T03, T04, T05, M02, M04, M05.
- **Proposed commit.** `feat: move the configurator to ecmact 3 and drop the shadow root walk from the tests`

### P4 - Verification and documents

#### US4.1 Browser comparison of the two builds, hostile page and sizes

As the owner I want measured proof that the widgets look the same and that a page cannot restyle them, so that I can release without checking every widget by eye.

- **Affected parts.** `.compare.local/` (not committed), new `docs/sessions/06122026-Ecmact3Migration/comparison-report.html`; source and tests only where a deviation is fixed (the fix belongs to the story of that area and gets a test).
- **Steps.** Build 3.x; `capture.ts` fills `.compare.local/2x/` from `.baseline.local/2x` and `.compare.local/3x/` from the new build. Capture **both** builds in the Shuriken browser pane with the collector as it is now, so that both sides carry the same hash: every scenario on the clean page; with H1 only; with H1 + H2 + H3; with the non-important host rule of H2 only; N8 (3.x only); the configurator G1-G3; one scenario with the script before and one with the script after the element; the filmstrip of the track change with and without reduced motion. Read the console of every capture. Compare. Measure the sizes. Check `/embed` for one now playing widget and one list against the mock Worker, started by the implementer on port 8790 only if the port is free and stopped by its PID.
- **Acceptance criteria.**
  - [x] AC-01 Parity (V01-V05, C01): for N1-N7, V1-V2, P1-P3, L1-L7, F1-F2 and G1-G3 the 3.x capture equals the 2.x capture taken with the same collector hash: same parts and text, boxes within 0.5 px, equal computed properties. In G3 the iframe and the image are compared by their boxes only (3.7). **Evidence: report section 1, AC-01: 21 widget scenarios + G1, G2, G2b, G3, 0 differences. Narrowed by D24 (intended difference 8 for the cover ghost).**
  - [x] AC-02 Isolation (S02): with H1 only, every scenario on the 3.x build equals its clean capture, relative to the content box of the host. **Evidence: report section 1, AC-02: 22 scenarios, 0 differences. Narrowed by D24(1): the configurator G1-G3 is not held to it (intended difference 7).**
  - [x] AC-03 Parity of what the page may do (S05): with H1 + H2 + H3 the 3.x capture equals the 2.x capture. **Evidence: report section 1, AC-03: 21 widget scenarios, 0 differences. Narrowed by D24(1) for G1-G3.**
  - [x] AC-04 Host styles (S06): with the non-important host rule only, the box of every host equals the clean page. **Evidence: report section 1, AC-04.**
  - [x] AC-05 Edge case, the check can fail: between the clean capture and the H1 + H2 + H3 capture of the same build, at least the box of the host and at least one inherited property of a text part (`text-align`, `text-transform`, `font-style` or `letter-spacing`) differ. A comparison that reports no difference there is broken and stops the story. **Evidence: report section 1, AC-05 (the check does find the differences between clean and hostile captures).**
  - [x] AC-06 First paint (V08): for the script before and after the element, the page records, synchronously after the upgrade of the element, that every styled element has its class, that the rule of that class is in the shadow root and that no rule contains `undefined`; the record is part of the capture JSON. **Evidence: report section 4, AC-06 (22 clean captures and 6 with the script after the element, 0 faults).**
  - [x] AC-07 `cover-colors` (V09, N8): the accent of the card is the color expected for the sample cover; with a cover address that cannot be read the theme colors stay (error case). **Evidence: report section 4, AC-07 (accent #9239c6 equals the independent calculation; unreadable covers fall back to the theme).**
  - [x] AC-08 Custom properties (E06): N7 equals the baseline; with `--widget-accent` set on the host in N8 the public color wins. **Evidence: report section 4, AC-08.**
  - [x] AC-09 Track change (V07): the filmstrip of the 3.x build equals the one of US1.1 frame by frame for the boxes and opacities of the animated parts; with reduced motion no animation exists in either build. **Evidence: report section 4, AC-09; met under D24(2) (6 of 7 animations equal frame by frame; the cover ghost for an unchanged address is intended difference 8).**
  - [x] AC-10 Rule count (P02): where US2.3 or US2.4 could not count rules in happy-dom, the count after 50 tracks is taken here and equals the count after the second track. **Evidence: report section 4, AC-10 (card 32 / 32 / 32, vinyl 20 / 20, pill 15 / 15).**
  - [x] AC-11 Quiet console (T05): the console of every 3.x capture has no line that starts with `ecmact:` and no uncaught error. **Evidence: report section 4, AC-11 (110 console files, no `ecmact:` line, no uncaught error).**
  - [x] AC-12 `/embed?widget=now-playing` and `/embed?widget=recent` render with the new `widget.js` and take their data from the origin of the script (E05, E08); `git diff --stat main` shows no file under `packages/shared` and `packages/worker`. **Evidence: report section 4, AC-12 (`/embed` of now-playing and recent; `git diff --stat main -- packages/shared packages/worker` empty).**
  - [x] AC-13 Sizes (P01): the report has the table baseline / new / difference in bytes and per cent, raw and `gzip -9`, for `widget.js` and the configurator chunk. The built `widget.js` contains neither `popstate` nor `pushState` (P03). **Evidence: report section 5 (sizes); `popstate` and `pushState` not in the built `widget.js` (search at F5). Sizes after the F5 fixes: section 10 of this plan.**
  - [x] AC-14 Error case: every deviation that cannot be removed is listed in the report with its scenario, part and property and goes to the owner as a question; none is accepted silently. **Evidence: report section 2 (differences 7 and 8, decided by D24).**
  - [x] AC-15 `comparison-report.html` exists (`<!doctype html>`, `<meta charset="utf-8">`), names the engine version of the pane and the collector hash; `npm run check` and `npm run build` are green on the head of the branch. **Evidence: `comparison-report.html` has `<!doctype html>` and `<meta charset="utf-8">`; `CI=true npm run check` and `npm run build` green after the F5 fixes. Not verified: Safari, Firefox and the CORS header of `i.scdn.co` (owner checks).**
- **Tests.** The scripted comparison; no new unit test unless a fix needs one.
- **Estimate.** M. **Depends on.** US3.1.
- **Requirements.** S02, S03, S05, S06, V01-V05, V07-V09, C01, C05, E05, E06, E08, P01, P02, P03, T04, T05, M04.
- **Proposed commit.** `docs: add the comparison report of the 2.x and 3.x builds`

#### US4.2 Documents

As a reader of the repository I want the documents to describe the code as it is.

- **Affected parts.** `README.md`, `docs/architecture.md`, `docs/handoff.md`.
- **Description.** README: the table "Built on ECMact" (attributes are plain values, the store is read from the store, no `configure` row), the measured size of `widget.js`, the sentence about `data-part` with how a part is reached, `cover-colors` reading the small image. Architecture: the paragraphs "Styles" and "Layout" and the sentence about attributes as signals. Handoff: state, decisions by number, what is left.
- **Acceptance criteria.**
  - [x] AC-01 A search of `README.md` and `docs/architecture.md` for "own Shadow DOM", "ECMact hosts" and "attributes as signals" finds nothing. **Evidence: search of `README.md` and `docs/architecture.md` at F5 finds none of the three phrases.**
  - [x] AC-02 The size in the README is the `gzip -9` figure of US4.1. **Evidence: README figure equals report section 5 (`gzip -9`); F5 fixes change it by +9 bytes (section 10 of this plan).**
  - [x] AC-03 Edge case: no sentence promises more than the code does. The README names `host.shadowRoot.querySelector('[data-part="..."]')` as the way to a part and does not name the internal custom properties or the generated classes as something a page may use. **Evidence: README names `host.shadowRoot.querySelector('[data-part="..."]')` as the way to a part; reviewed in F5.**
  - [x] AC-04 `docs/handoff.md` is at most 3 kB and follows the template of the skill; `npm run check` and `npm run build` are green on the head of the branch. **Evidence: `docs/handoff.md` is under 3 kB (checked with `wc -c` after the 1.2 update); `CI=true npm run check` and `npm run build` green.**
- **Tests.** Review; `npm run format:check`.
- **Estimate.** S. **Depends on.** US4.1.
- **Requirements.** M03, P01, E07, T04, M04.
- **Proposed commit.** `docs: describe the ecmact 3 structure in the readme and the architecture`

## 5. Manual steps of the owner

| When            | Step                                                                                                                                                                                                                                                                                                        |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Before F4       | Say "create" for the issue of section 6 (D16); its number replaces `<issue>` in this plan and in the branch name.                                                                                                                                                                                           |
| During F4       | Ask for the commit of each story, the push and the pull request (the implementer does none of them unasked).                                                                                                                                                                                                |
| After US4.1     | Look at the pairs of screenshots and accept them (criterion (d) of the parity requirements); decide the deviations of AC-14, if any.                                                                                                                                                                        |
| After US4.1     | Safari by hand on the fixture pages: at least N1, N4, N5, N8, P1, L1, the configurator with an open select and palette (G2), and the hostile page.                                                                                                                                                          |
| After F5        | Approve the review, then merge the pull request as a squash and delete the branch locally and on origin.                                                                                                                                                                                                    |
| After the merge | Deploy (`npm run build`, `npx wrangler deploy`, `docs/deployment.md`). On the deployed Worker check `cover-colors` with real Spotify covers: whether `i.scdn.co` lets the canvas read them is not verified. To roll back, deploy the previous commit again or roll the Worker back to its previous version. |

## 6. Tracker (F3)

Proposal, not created. Creating it is asked of the owner (D11, D16).

| Type  | Title                                 | Parent                                        | Labels                                                 | Estimate | Dependencies |
| ----- | ------------------------------------- | --------------------------------------------- | ------------------------------------------------------ | -------- | ------------ |
| Story | Migrate the front end to ecmact 3.1.1 | none: by D16 this one issue is the whole work | `enhancement` (exists in the repository; no new label) | L        | none         |

The description follows the story template of the skill: scope from section 4 of the specification, the ten user stories of this plan as a checklist, links to the specification and the plan. The stories keep their numbers from this plan (`US2.3`) and refer to the issue; they are not issues of their own.

## 7. Coverage of the requirements

Every requirement of the specification is covered by at least one story, and each story named here has an acceptance criterion for it.

| Requirement                            | Stories                                                                                                                                   |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| E01 tag names                          | US2.1                                                                                                                                     |
| E02 attributes                         | US2.1                                                                                                                                     |
| E03 absent and empty                   | US2.1 (reader, `api`), US2.3 (`cover-blur`, `link`), US2.4 (`radius`)                                                                     |
| E04 live attribute changes             | US2.1, US2.3                                                                                                                              |
| E05 API origin                         | US4.1                                                                                                                                     |
| E06 custom properties                  | US2.3, US4.1                                                                                                                              |
| E07 `data-part` hooks                  | US1.1, US2.3, US2.4, US2.5, US2.6, US4.2                                                                                                  |
| E08 Worker unchanged                   | US4.1                                                                                                                                     |
| E09 wrong values                       | US2.3                                                                                                                                     |
| S01 one shadow root                    | US2.3, US2.4, US2.5, US2.6                                                                                                                |
| S02 selectors do not reach inside      | US4.1                                                                                                                                     |
| S03 nothing added to the page          | US2.3, US4.1                                                                                                                              |
| S04 no shared stylesheet               | US2.1                                                                                                                                     |
| S05 parity of host and inherited rules | US1.1, US4.1                                                                                                                              |
| S06 host styles inline                 | US2.1, US2.3, US4.1                                                                                                                       |
| V01 card                               | US1.1, US2.3, US4.1                                                                                                                       |
| V02 vinyl                              | US1.1, US2.4, US4.1                                                                                                                       |
| V03 pill                               | US1.1, US2.4, US4.1                                                                                                                       |
| V04 lists, stable rows                 | US1.1, US2.5, US4.1                                                                                                                       |
| V05 profile                            | US1.1, US2.6, US4.1                                                                                                                       |
| V06 common behaviour                   | US2.2                                                                                                                                     |
| V07 moving parts of the card           | US1.1, US2.3, US4.1                                                                                                                       |
| V08 first paint                        | US2.3, US4.1                                                                                                                              |
| V09 `cover-colors`                     | US2.2, US2.3, US2.4, US4.1                                                                                                                |
| B01 everything stops                   | US2.2, US2.3, US2.4, US2.5, US2.6                                                                                                         |
| B02 put back                           | US2.3, US2.4, US2.5                                                                                                                       |
| B03 moved                              | US2.3                                                                                                                                     |
| B04 independent widgets                | US2.3                                                                                                                                     |
| B05 second load                        | US2.3                                                                                                                                     |
| C01 configurator parity                | US1.1, US3.1, US4.1                                                                                                                       |
| C02 controls                           | US3.1                                                                                                                                     |
| C03 preview                            | US3.1                                                                                                                                     |
| C04 snippets                           | US3.1                                                                                                                                     |
| C05 document styles, outside click     | US3.1, US4.1                                                                                                                              |
| C06 listeners do not pile up           | US3.1                                                                                                                                     |
| P01 sizes                              | US1.1, US4.1, US4.2                                                                                                                       |
| P02 rule count                         | US2.3 (card), US2.4 (vinyl, pill), US4.1                                                                                                  |
| P03 no leftovers                       | US4.1 (with B01)                                                                                                                          |
| T01 no library internals in tests      | US2.3, US3.1                                                                                                                              |
| T02 no case lost                       | US1.1, US3.1                                                                                                                              |
| T03 new cases                          | US2.1-US2.6, US3.1                                                                                                                        |
| T04 `npm run check`                    | US3.1, US4.1, US4.2                                                                                                                       |
| T05 quiet tests                        | US2.5, US3.1, US4.1                                                                                                                       |
| M01 one version                        | US2.1                                                                                                                                     |
| M02 no removed form                    | US2.2-US2.6, US3.1                                                                                                                        |
| M03 documents                          | US4.2                                                                                                                                     |
| M04 no half state on `main`            | US3.1, US4.1, US4.2 (`npm run check` and `npm run build` on the head of the branch), and the squash merge of the pull request (section 2) |
| M05 full 3.x style                     | US2.2-US2.6, US3.1 (each with its list of the remaining `computed`)                                                                       |

## 8. Risks, limits and what is not verified

**Choices made in this plan** (details inside D1-D19, listed so that they can be overruled):

- the names of the internal custom properties (3.3) and that only the three now playing widgets and the color field use them;
- the lifetime helper, its working name and its rules (3.2);
- one signal per mutable field or one per row model inside a row (3.5), left to the implementer;
- fixtures as a TypeScript folder in the package, served by Vite on port 5190 from `.compare.local/`, with the archive of 2.x in `.baseline.local/` (3.7);
- three more computed properties in the collector than the specification lists (3.7);
- the track change recorded as a filmstrip at fixed animation times, because the browser command has screenshots and no video;
- the baseline `data-part` lists as a Vitest snapshot;
- screenshots stay in the ignored folders, only the report page is committed;
- per-story gates narrower than `npm run check` between US2.1 and US2.6 (section 2).

**Behind the decisions, for the main session.** The specification 1.2 was not edited for this version of the plan. Three places in it are older than D17-D19: its header lists D1-D16; section 7.6 ("stable rows") still describes reusing models with equal fields, where D18 now sets the key and the signals; section 7.3 lists 20 computed properties, the collector reads 23. The module map W02 still marks the listeners of the select and the color field as open, which D15 closed.

**Not verified.**

- Nothing of 3.1.1 was installed or run. The first real evidence is US2.1.
- That the Shuriken browser pane can open `http://127.0.0.1:5190`, that `eval` returns a value large enough for one scenario, and that the `currentTime` of the paused animations can be set for the filmstrip. US1.1 finds out with the 2.x build, before anything depends on it.
- Whether happy-dom exposes the rules of an adopted stylesheet in a shadow root, resolves a custom property across the shadow boundary, and has images and a canvas that the tests can drive without the stubs this plan assumes. Each affected criterion names its fallback in the browser.
- That Prettier skips the two ignored folders through `.gitignore` (its default since version 3); if it does not, `.prettierignore` gets the same pattern in US1.1.
- That Vitest with `CI=true` refuses to write a snapshot (the plan relies on it and on `git diff` to prove that the snapshot is unchanged).
- The CORS header of `i.scdn.co` (owner's step after the deploy).
- The approval of the specification and of this plan is the main session's, under D11; the architect did not see the owner's delegation.

## 9. Changes in 1.1

Findings of the review of 1.0 by `sdd-reviewer`, all accepted, and the decisions D17-D19.

| Finding                               | Change                                                                                                                                                                                                                                                                                                             |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1 ESLint reads the ignored folders    | `'**/*.local'` in `globalIgnores`; `eslint.config.ts` in the affected parts of US1.1; AC-08 of US1.1.                                                                                                                                                                                                              |
| 2 Rows of `<spotify-recent>`          | D18; section 3.5 rewritten; US2.5 AC-03 to AC-07 per kind of list; the accepted limit of 1.0 is gone.                                                                                                                                                                                                              |
| 3 Missing criteria                    | US2.3 AC-07 (E03 for `cover-blur` and `link`), AC-11 (E06); US2.4 AC-06 (P02 for vinyl and pill); US1.1 AC-04 and US4.1 AC-09 (V07 filmstrip); `npm run build` in the gates of US3.1, US4.1, US4.2 (M04); lists of the remaining `computed` in US2.2, US2.5, US2.6 (M05); the coverage table follows the criteria. |
| 4 Ownership of effects                | Rules in 3.2; US2.3 AC-14 (three track changes, then `remove()`, zero timers).                                                                                                                                                                                                                                     |
| 5 The check that can fail             | US4.1 AC-05 rewritten; `font-style`, `text-transform`, `text-align` added to the collector.                                                                                                                                                                                                                        |
| 6 Review cadence                      | D17; checkpoint after US2.2 in sections 1, 2 and 4.                                                                                                                                                                                                                                                                |
| 7 Baseline that can be trusted later  | Collector hash in every capture; both builds captured again in US4.1 with one collector; tarball of `ecmact@2.6.1` and the commit hash in `.baseline.local/`; track change and row identity recorded on 2.x (US1.1 AC-04, AC-05); one public folder for the fixture server.                                        |
| 8 Narrow gate                         | US2.1 removes the old `Props` and fixes the builder type (AC-06); `tsc -p fixtures` runs on its own; the contract test runs with `CI=true`.                                                                                                                                                                        |
| 9 Criteria that could not be measured | US4.1 AC-06 records the class and the rule synchronously after the upgrade; US2.4 AC-07 uses counters.                                                                                                                                                                                                             |
| 10 Warnings are logged once           | Rule in section 2; US2.5 AC-09 uses addresses of its own; US4.1 AC-11 reads the console.                                                                                                                                                                                                                           |
| 11 Search of T01                      | US3.1 AC-09 also covers `data-ecmact` and `em-` class and element selectors.                                                                                                                                                                                                                                       |
| 12 Servers and reach                  | Mock Worker only on a free port and stopped by PID; G3 compares the boxes of the iframe and the image only.                                                                                                                                                                                                        |
| 13 References                         | Specification 1.2 in the header; D14 and D15 in `docs/decisions.md` name the real stories; `docs/handoff.md` written at the end of F2.                                                                                                                                                                             |
| 14 Color field                        | D19; section 3.3; US3.1 AC-08.                                                                                                                                                                                                                                                                                     |
| Labels                                | Section 6 uses the existing label `enhancement` only.                                                                                                                                                                                                                                                              |

## 10. Changes in 1.2

Findings of the final review (F5) by `sdd-reviewer` (Opus 5.5), decided in D25; decisions D20-D25 are in `docs/decisions.md`. D20 (implementation in the planning session, uncommitted), D21 (small choices after US1.1), D22 (choices after the checkpoint review), D23 (`deepAll` stays in the collector), D24 (intended differences 7 and 8), D25 (the findings below).

| Finding                      | Change                                                                                                                                                                                                                                                                                |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 AC evidence                | Every acceptance criterion is ticked with its evidence (test file and name, report section, or the decision that narrows it). Not verified are named in the criterion itself and in "Not verified" below.                                                                             |
| 2 Equal poll rewrote the DOM | `track` is a new object on every poll. Track-derived `computed`s now compare with `Object.is` (`square`, `bleed`, `href`, `linked`, texts), so an equal poll writes only the progress parts. Tests: "an equal poll" in `widget.test.ts` and `pill-vinyl.test.ts`, red before the fix. |
| 3 `em-` in a test            | `widget.test.ts` takes the first class token as the `ruleOf` helpers do.                                                                                                                                                                                                              |
| 4 `docs/architecture.md`     | "Lifetime" and the row signals sentence corrected (the list poller, the accent and the swap timer are effects owned at the top level; `link` is one shared `linked` signal of the widget, D25).                                                                                       |
| 5 Known limitation (Adjust)  | Per-row `computed`s of the list widgets stay subscribed until the widget leaves: in ecmact 3.1.1 a `computed` unsubscribes only on the next read. No change here; the owner may open an issue in `ecmact`.                                                                            |
| 6 Second load (Adjust)       | A real second load of the built `widget.js` (the `takenName` path of B05) is not verified; owner check.                                                                                                                                                                               |
| 7 Shared helpers             | `timingStyle`, `hides` and `hiddenWhenIdle` live in `src/lib/common.ts` with `Object.is`; `texts` in `profile.ts` too.                                                                                                                                                                |

Sizes after the fixes (`gzip -9`): `widget.js` 23,544 bytes (23,535 in report section 5), configurator chunk 29,294 (29,284).

**Deviation recorded (D25).** D18 named `link` as a signal inside a row; the code uses one `linked` signal shared by the rows of a widget. Same behaviour (US2.5 AC-08).

**Verified after the merge request (2026-12-06, main session).** B05 `takenName` path: a page loading the built `widget.js` twice throws "ecmact: the element name \"spotify-widget\" is already defined by another copy of ecmact or by other code on this page" and the first copy renders `<spotify-recent>` (Shuriken pane). Safari and Firefox (macOS, current versions): the scenarios N1-N5, N8, V1, V2, P1, P2, L1, L3, L5, F1 and N1/L1 with H1+H2+H3 render the same as in the Chromium pane, inherited styles of H3 pass as in 2.x (D3). CORS: `i.scdn.co` answers `access-control-allow-origin: *` for the thumb and the large cover.

## 11. Appendix: the 48 old cases and the remaining `computed(`

**The 48 test cases of `main` and where they are now.**

| Old file (cases)                                    | Now                                                                                                                                                                      |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `widget.test.ts` (11)                               | `test/widget.test.ts` "<spotify-widget>", same 11 names (shows the playing track ... keeps the wave progress when only the listening bar is hidden)                      |
| `pill-vinyl.test.ts` (5)                            | `test/pill-vinyl.test.ts` "<spotify-pill>" (3), "<spotify-vinyl>" (2), same names                                                                                        |
| `lists.test.ts` (11: `agoOf` 1, lists 9, profile 1) | `test/lists.test.ts` "agoOf" and "list widgets (AC-01)" (9); "shows the profile with a short follower count" moved to `test/profile.test.ts` (AC-01)                     |
| `configurator/configurator.test.ts` (13)            | `test/configurator/configurator.test.ts` "configurator", same 13 names (one renamed: "uses no native form controls at all, in the page and in the preview widget (C02)") |
| `configurator/snippets.test.ts` (8)                 | unchanged                                                                                                                                                                |

`test/deep.ts` is deleted. New files: `contract.test.ts`, `lib.test.ts`, `profile.test.ts`, `props.test.ts`, `fixtures/*.test.ts`.

**Remaining `computed(` per file (section 7.5 of the specification).** Reasons: A = read by `$` props, which take a value or a signal, not a function; B = read by more than one place; C = read by an effect or a peek; D = needs an equality function (`Object.is`) because the source is a new object on every poll or change; E = the library takes an object or a signal (`ThemeProvider`).

| File                           | Count | Which and why                                                                                                                                                                                                                                                                                   |
| ------------------------------ | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lib/common.ts`                | 5     | `options` (B, C), `palette` (B, C), `theme` (E), and `hides`, `hiddenWhenIdle` (A, D, shared helpers)                                                                                                                                                                                           |
| `lib/now-playing.ts`           | 2     | `state` (B, D), `track` (B; readers derive primitives with `Object.is`, D25); the cover `source` is in `followCoverAccent` (C, D)                                                                                                                                                               |
| `card/card.ts`                 | 21    | `idle`, `playing`, `horizontal`, `trackId`, `coverUrl`, `square`, `bleed`, `href`, `linked`, `backdropUrl`, `backdropShown`, `labelTextHidden`, `statusHidden`, `timings`, `title`, `artist`, `album`, `total`, the two `$size`s and the scrim `$hidden` (A or B; D for the track-derived ones) |
| `pill/pill.ts`                 | 9     | `idle`, `playing`, `href`, `linked`, `coverUrl`, `trackId`, `timings`, `title`, `artist` (A or B; D for the track-derived ones)                                                                                                                                                                 |
| `vinyl/vinyl.ts`               | 7     | `idle`, `href`, `linked`, `coverUrl`, `title`, `artist`, `labelTextHidden` (A or B; D for the track-derived ones)                                                                                                                                                                               |
| `lists/list.ts`                | 7     | `texts`, `linked`, `query` (C), `models` (B), three per-row `$hidden` (A; the known limitation of finding 5)                                                                                                                                                                                    |
| `lists/profile.ts`             | 2     | `texts` (D), `$linked` (A)                                                                                                                                                                                                                                                                      |
| `configurator/configurator.ts` | 4     | `themeName`, `themeColors`, `current` (B, C), `hiddenWhen` (A, D)                                                                                                                                                                                                                               |
| `configurator/controls/*`      | 5     | `select` 2, `color-field` 1, `toggle` 1, `tabs` 1 (A, D)                                                                                                                                                                                                                                        |
