# Decisions

The full dated log of decisions of this project. `docs/handoff.md` refers to them by number. A decision is not reopened without the owner.

How the decisions reached this file: D1 and D2 came with the assignment; D3 to D10 were given by the owner on 2026-12-06 in answer to section 9 of the specification 1.0 and were passed to the architect by the main session; D11 is the delegation the main session reported; D12 to D19 were made by the main session under D11. The architect saw none of the owner's messages directly, so each entry names its source.

## D1 - 2026-12-06 - The ecmact 3 migration goes through the full spec driven development process

- **Decision.** The migration of `packages/widget` from `ecmact` 2.6.1 to 3.1.1 runs through all phases: specification (F1), plan (F2), tasks in GitHub Issues (F3), implementation in a new session (F4), review by `sdd-reviewer` (F5), handoff (F6).
- **Decided by.** The owner, in the assignment of 2026-12-06.
- **Why.** Not recorded in the assignment. Context from the repository: the change touches every module of the front end (25 of 32 source files import `ecmact`), and the widgets run on third-party pages.
- **Alternatives.** The assignment does not say which alternatives the owner weighed. Listed by the architect for the record:
  - the "small fix" path of the rule (an issue, the change with tests, review, no specification and no plan) - does not fit, the change is not a one-liner and has open design questions;
  - a direct rewrite in one session without documents - no recorded acceptance criteria and no review by another model.
- **Documents.** `docs/plans/2026-12-06-ecmact-3-migration-spec.md`.

## D2 - 2026-12-06 - Style isolation stays at the widget level

- **Decision.** Each widget registered with `defineWidget` stays the Shadow DOM boundary. Everything inside a widget is plain ecmact 3.x elements (`tags`, `styled`) in that one shadow root. The CSS of a third-party page must not leak into a widget.
- **Decided by.** The owner, in the assignment of 2026-12-06.
- **Why.** Not recorded in the assignment. Context from the library: in 3.x `tags` and `styled` elements have no host and no shadow root of their own, and "style isolation exists only inside an `em` component or a widget" (migration guide of ecmact 3.0).
- **Alternatives.** The assignment does not say which alternatives the owner weighed. Listed by the architect for the record:
  - keep one shadow root per part by wrapping every part in an `em` component - closest to the 2.x structure, but keeps a custom element host and a shadow root per part (60 component hosts in the now playing card today: 59 styled parts and the theme provider);
  - render widgets into the light DOM (`shadow: false`) - the page CSS would style the widget, which the decision forbids.
- **Documents.** `docs/plans/2026-12-06-ecmact-3-migration-spec.md` (requirements S01-S06), `docs/sessions/06122026-Ecmact3Migration/dom-and-module-map.html` (W01).
- **Scope.** Made precise by D3.

## D3 - 2026-12-06 - What "must not leak" in D2 means

- **Decision.** D2 means that the selectors of a page do not reach inside a widget. Inherited properties of the page (`text-align`, `letter-spacing`, `text-transform`, a `line-height` that a part does not set itself) keep today's behaviour: they reach the widget as they do with 2.x, and the migration is measured against that. A reset of inherited styles is a separate future issue.
- **Decided by.** The owner, 2026-12-06, question Q9 of the specification 1.0 (passed on by the main session).
- **Alternatives.** A reset of inherited properties at the root of every widget as part of this migration - a visible change for embedders that rely on inheritance today, and work outside a pure migration.
- **Documents.** Specification 1.1: S02, S05, section 7.4.

## D4 - 2026-12-06 - Attributes are read raw from the host

- **Decision.** One adapter in `packages/widget/src/lib/props.ts` gives every attribute as `string | null`: it reads the 3.x prop, so that the reactive function follows the attribute, and returns the raw attribute of the host, so that "absent" stays `null`. `parseOptions` in `packages/shared` stays untouched.
- **Decided by.** The owner, 2026-12-06, question Q4 (passed on by the main session).
- **Why.** In 3.x a default of a widget attribute cannot be `null`, and `parseOptions` tells an absent attribute (`null`, the default) from an empty one (`''`, which for a flag means "on").
- **Alternatives.** A marker string as the default of every attribute; typed defaults (numbers and booleans) read by the library, which changes how values are read; waiting for a `null` default in `ecmact` 3.2.
- **Documents.** Specification 1.1: E02, E03, section 7.1.

## D5 - 2026-12-06 - One branch and one pull request, merged as a squash

- **Decision.** The migration is delivered on one branch with one pull request. The plan splits the work into user stories by area, and each story is one or more commits on that branch. The pull request is merged as a squash, so `main` receives one commit and never holds a half-migrated state.
- **Exception recorded.** This departs from "one user story is one branch and one PR" of the spec driven development rule, for this migration only.
- **Decided by.** The owner, 2026-12-06, question Q2 (passed on by the main session).
- **Why.** With one version of the library installed a half-migrated package does not pass the type check, so a pull request per area cannot be green.
- **Alternatives.** Two pull requests to `main` with both versions of the library installed under an npm alias; an integration branch with a pull request per area.
- **Documents.** Specification 1.1: M04.

## D6 - 2026-12-06 - The code moves to the full 3.x style

- **Decision.** The code uses the 3.x forms everywhere they apply, not only where 3.x removed the 2.x form: function children, `each`, values and actions of a store read from the store itself, and the other forms of section 7.5 of the specification. Where 3.x has no form (for example a `$` prop of a styled element does not take a function), the code keeps what works, and the specification says why.
- **Decided by.** The owner, 2026-12-06, question Q3 (passed on by the main session). The architect had recommended the other option, "required forms only".
- **Alternatives.** Required forms only: replace what 3.x removed and keep `computed` signals for every derived value.
- **Documents.** Specification 1.1: M05, section 7.5.

## D7 - 2026-12-06 - No size limit, the size is measured and reported

- **Decision.** The build has no size limit. The gzip size of `widget.js` and of the configurator chunk is measured before and after and reported.
- **Decided by.** The owner, 2026-12-06, question Q8 (passed on by the main session).
- **Alternatives.** Not larger than today; at most 10 % larger with a stop above it (the architect's recommendation).
- **Documents.** Specification 1.1: P01.

## D8 - 2026-12-06 - `cover-colors` starts working, as an intended change

- **Decision.** It is accepted that the option `cover-colors` starts to work in the widgets with 3.x. Today it has no effect in the elements: the image and the canvas of `src/lib/cover-color.ts` are 2.x component hosts that are never connected, so they never create their inner elements and the accent never arrives. In 3.x the same calls return real elements. The change gets its own requirement and its own scenario and is not measured against the 2.x build.
- **Decided by.** The owner, 2026-12-06, question Q10, raised by the review of the specification 1.0 (passed on by the main session).
- **Alternatives.** Keep the option without effect in the elements to hold strict parity; fix it in a separate task after the migration.
- **Not verified.** Whether the image host of Spotify (`i.scdn.co`) sends the CORS header that the canvas needs. Without it the option keeps the colors of the theme.
- **Documents.** Specification 1.1: V09, scenario N8, risk R3.

## D9 - 2026-12-06 - The look and the isolation are checked in the Shuriken browser pane

- **Decision.** Fixture pages (a clean one and one with hostile CSS) with a frozen clock and paused animations; a scripted comparison of the 2.x build and the 3.x build with screenshots, run in the Shuriken browser pane (Chromium-based, driven by the `shuriken browser` command). No new dependency. Safari is checked by hand by the owner.
- **Decided by.** The owner, 2026-12-06, question Q7 (passed on by the main session).
- **Alternatives.** A browser test runner as a new dev dependency with permanent tests; unit tests only.
- **Documents.** Specification 1.1: sections 7.3 and 7.4, S02, S05, V01-V09, C01.

## D10 - 2026-12-06 - Values that follow the track are custom properties

- **Decision.** Values that change with every track (the address of the cover behind the card, the colors taken from the cover) are set as CSS custom properties through the `style` prop, and the styled templates read them with `var(...)`. The number of CSS rules of a widget must not grow while it plays; the requirement P02 is mandatory.
- **Decided by.** The owner, 2026-12-06, question Q6 (passed on by the main session).
- **Why.** In 3.x every distinct style text of a styled element adds a rule to the root, and a rule is never removed.
- **Alternatives.** Keep the templates as they are and accept the growth.
- **Documents.** Specification 1.1: P02, risk R6.

## D11 - 2026-12-06 - The owner delegates further decisions of the migration to the main session

- **Decision.** The owner delegated all further decisions of this migration to the main session ("с этого момента решай сам" - "from now on decide yourself"), without limiting the scope.
- **Source.** The owner's message in the main session on 2026-12-06.
- **Scope.** The open questions (Q1, Q5), the approval gates of the specification and the plan, and decisions inside the implementation. Outward-facing actions (GitHub issues, commits, push, PR) are still asked of the owner.
- **Documents.** D12, D13.

## D12 - 2026-12-06 - The dependency range is `^3.1.1`

- **Decision.** `packages/widget/package.json` declares `ecmact` as `^3.1.1`; the lock file resolves it to 3.1.1.
- **Decided by.** The main session under the owner's delegation (D11), question Q1. It follows the architect's recommendation.
- **Alternatives.** `~3.1.1`; the exact version `3.1.1`.
- **Documents.** Specification 1.1: M01.

## D13 - 2026-12-06 - A widget that is put back starts clean

- **Decision.** A widget that was removed from a page and is put back renders from a clean state, the documented behaviour of 3.x: transparent, one request, fade-in. The last answer is not kept across a removal.
- **Decided by.** The main session under the owner's delegation (D11), question Q5. It follows the architect's recommendation.
- **Alternatives.** Keep the last answer on the host and paint it at once on return.
- **Documents.** Specification 1.1: B02, risk R1.

## D14 - 2026-12-06 - The cover accent is read from the small image

- **Decision.** The accent of `cover-colors` (V09) is read from `thumbUrl`, the small image that `docs/api.md` documents for colors, and from `coverUrl` only when `thumbUrl` is absent. `cover-colors` therefore adds no second request for the large cover.
- **Decided by.** The main session under the owner's delegation (D11), after the architect reported that the widgets read the accent from `coverUrl`.
- **Context.** The Worker already does the same for `/card.svg` (`track.thumbUrl ?? track.coverUrl` in `packages/worker/src/card/card.ts`).
- **Alternatives.** Keep `coverUrl` and accept the second large request; treat it as a separate issue after the migration.
- **Documents.** Plan `docs/plans/2026-12-06-ecmact-3-migration-plan.md`: US2.2, US2.3, US2.4.

## D15 - 2026-12-06 - No `em` components for the configurator controls

- **Decision.** The listeners that the configurator controls put on `document` are attached without new `em` components, with a lifecycle that 3.1.1 has for plain elements. Only if 3.1.1 had no such way would an `em` component be used and recorded.
- **Decided by.** The main session under the owner's delegation (D11).
- **Mechanism chosen in the plan.** An `effect` created when the control is built, which reads the `open` signal of the control, adds the `pointerdown` listener only while the control is open and removes it in the function the effect returns. `effect` with a returned cleanup is public API of 3.1.1 and needs no host. No `em` component is needed.
- **Alternatives.** `em` components with `mounted` (a host element and a shadow root per control); a listener that stays on `document` for the life of the page, added in `ref`.
- **Documents.** Plan: US3.1, section 3.6; specification: C05, C06, section 7.6.

## D16 - 2026-12-06 - One GitHub issue for the whole migration

- **Decision.** The migration has one issue in GitHub Issues; the user stories of the plan refer to it. The branch is `feature/<issue>-ecmact-3-migration`; until the issue exists the plan writes `<issue>` as a placeholder. Issue #1 was created on 2026-12-06; the branch is `feature/1-ecmact-3-migration`.
- **Decided by.** The main session under the owner's delegation (D11). Creating the issue is an outward-facing action and is still asked of the owner (D11).
- **Alternatives.** One issue per user story under a milestone, as the rule describes for a feature with several pull requests.
- **Documents.** Plan: section "Tracker".

## D17 - 2026-12-06 - Two reviews: a checkpoint after the foundation and the full review at the end

- **Decision.** `sdd-reviewer` reviews the migration twice: once after US2.2 of the plan (the dependency, the attribute adapter, the shared `lib`, the lifetime helper), and once at the end of the feature (F5).
- **Decided by.** The main session under the owner's delegation (D11), on a finding of the review of the plan 1.0.
- **Why.** The rule asks for a review after every task for risky changes (permissions, payments, migrations, security). This is a migration of a library, not of data, so it is not in that class, but every later story stands on US2.1 and US2.2.
- **Alternatives.** One review at the end only; a review after every story.
- **Documents.** Plan 1.1: sections 1 and 2.

## D18 - 2026-12-06 - List rows keep their identity by address, changing fields are signals

- **Decision.** The key of a row for `each` is chosen in the widget: the `url` of the row plus its occurrence number in the list (`<url>#<n>`). The list keeps one stable row object per key. The fields that can change for the same key (the rank, the meta text such as the age, `link`) are signals inside the row, updated in place, and are not part of the identity. `packages/shared` is not touched.
- **Decided by.** The main session under the owner's delegation (D11), on a finding of the review of the plan 1.0.
- **Why.** The key that `packages/shared` gives a track row contains its meta text, so in `<spotify-recent>` a row would be rebuilt whenever its age text changes. With this decision V04 holds for all five lists.
- **Replaces.** The limit that the plan 1.0 accepted ("a row of the recent list is rebuilt when its age text changes").
- **Alternatives.** Accept that limit; change the key in `packages/shared`.
- **Documents.** Plan 1.1: section 3.5, US2.5.

## D19 - 2026-12-06 - The color of the color field is a custom property

- **Decision.** `$color` of the swatch and of the presets in `src/configurator/controls/color-field.ts` (lines 35, 65, 117) is set as a CSS custom property through `style`, as D10 does for the values that follow a track.
- **Decided by.** The main session under the owner's delegation (D11), on a finding of the review of the plan 1.0.
- **Why.** The swatch takes any color a user types; in 3.x every distinct style text adds a rule to the document that is never removed.
- **Alternatives.** Keep `$color` in the template and accept a rule per typed color.
- **Documents.** Plan 1.1: section 3.3, US3.1.

## D20 - 2026-12-06 - Implementation starts before the issue exists, uncommitted, in the planning session

- **Decision.** F4 starts on the local branch `feature/ecmact-3-migration` (renamed to `feature/1-ecmact-3-migration` once issue #1 existed) before the GitHub issue exists (F3 waits for the owner's "create"). Stories are not committed: commits wait for the owner's request; the branch is renamed to `feature/1-ecmact-3-migration` once the issue exists. Implementation runs in fresh `sdd-implementer` subagents started from the planning session, an exception to "F4 in a new session".
- **Source.** The main session under D11, on 2026-12-06.
- **Consequence.** One commit per story (D5) becomes the squash content of the single PR; the checkpoint review after US2.2 (D17) reviews the working tree diff against `main`.

## D21 - 2026-12-06 - Small choices after US1.1

- **Decision.** (1) The configurator capture G2 is split into G2 (theme select open) and G2b (accent palette open), because the two popups sit on different tabs. (2) US4.1 adds an npm script for `fixtures/capture.ts`. (3) The happy-dom "Iframe page loading is disabled" errors printed by `test/configurator/configurator.test.ts` count against T05 and are removed in US3.1 (stub or disable the preview iframe load in the test), not left as noise.
- **Source.** The main session under D11, on 2026-12-06, after the US1.1 report.

## D22 - 2026-12-06 - Choices after the checkpoint review of US2.1-US2.2

- **Decision.** (1) The `theme` given to `ThemeProvider` is built from a palette without the cover accent, so it stays the same object for a given set of options; the colours from the cover reach the templates only as the custom properties `--_accent`, `--_bars`, `--_progress` (D10). This keeps P02. (2) `createNowPlaying` owns its poller through `whileConnected`; only `createLive` (lists) returns a `start`, because its query can change. (3) The E01/E02 cases stay in `test/props.test.ts` instead of `test/contract.test.ts` (deviation from US2.1 "Affected parts"; same coverage, the US1.1 file stays untouched).
- **Source.** The main session under D11, on 2026-12-06, accepting all ten findings of the checkpoint review (D17) by `sdd-reviewer` (Opus 5.5).

## D23 - 2026-12-06 - `deepAll` stays in the fixtures collector

- **Decision.** T01 applies to `packages/widget/test`. `packages/widget/fixtures/collector.ts` keeps `deepAll`, because the collector must read the nested shadow roots of the 2.x baseline build with the same code (and hash) it uses for 3.x.
- **Source.** The main session under D11, on 2026-12-06, after the US3.1 report.

## D24 - 2026-12-06 - Two differences found by the browser comparison are accepted

- **Decision.** (U1) The configurator page G1-G3 is not held to S02/S05: it is our own page, never embedded in a third-party site, and hostile page CSS there is synthetic. Its 3.x plain elements match page selectors (risk R7). Added as intended difference 7; US4.1 AC-02/AC-03 count the widget scenarios only. (U2) The missing ghost animation on a track change with an unchanged cover address is accepted as intended difference 8: no visible change, and with a different address both builds make the ghost.
- **Source.** The main session under D11, on 2026-12-06, after the US4.1 report.

## D25 - 2026-12-06 - Findings of the final review (F5)

- **Decision.** Of the seven findings of the final review by `sdd-reviewer` (Opus 5.5): Agree 1 (AC evidence recorded in the plan, version 1.2), 2 (`Object.is` on track-derived `computed`s so an equal poll writes only the progress), 3 (no `em-` prefix in tests), 4 (`docs/architecture.md` corrected), 7 (shared `timingStyle`, `hides`, `hiddenWhenIdle` in `src/lib/common.ts` with one equality choice). Adjust 5: per-row `computed`s staying subscribed until the widget leaves is a limit of ecmact 3.1.1 (`computed` unsubscribes only on the next read); no change here, recorded as a known limitation and proposed to the owner as an issue in `ecmact`. Adjust 6: a real second load of the built `widget.js` (the `takenName` path of B05) is not verified; it is listed as not verified and as an owner check.
- **Deviation recorded.** D18 named `link` as a signal inside a row; the code uses one `linked` signal shared by the rows of a widget. Same behaviour (US2.5 AC-08); accepted.
- **Source.** The main session under D11, on 2026-12-06.

## D26 - 2026-12-22 - The dependency range is `^3.1.2`

- **Decision.** `packages/widget` depends on `ecmact@^3.1.2` (supersedes the range of D12). The release resolves the known limitation recorded in D25: a `computed` whose last reader is gone unsubscribes from its sources, so the per-row `computed`s of a removed list row no longer run. No source change, because the release has no new API; `show`, `match` and `virtualList` of ecmact `main` are not released and are not used.
- **Source.** The owner, on 2026-12-22, in answer to the proposal of issue #4.

## D27 - 2026-12-22 - `followers` is removed

- **Decision.** `followers` is removed from the profile and the artists: the types, the parsers, the texts, `/api/profile`, `/api/top-artists` and the profile card. The contract changes with it: `<spotify-profile>` and its card lose the `subtitle` part, and `hide="artist"` has no effect there.
- **Why.** Spotify removed the field from the user and artist objects (Web API changelog of February 2026, not restored in December 2026), and our code turned the missing field into 0, so production showed "0 followers".
- **Alternatives.** `number | null` with the line hidden when the number is unknown (recommended); leave it as is.
- **Source.** The owner, on 2026-12-22 (issue #6).
