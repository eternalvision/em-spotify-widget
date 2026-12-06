# em-spotify-widget

Embeddable Spotify widgets: custom elements on [ECMact](https://github.com/eternalvision/ecmact) (`packages/widget`), one Cloudflare Worker that reads the Spotify Web API and serves the widgets (`packages/worker`), shared parsing, options and texts (`packages/shared`). npm workspaces.

Handoff and state: `docs/handoff.md` · plans: `docs/plans/` · decisions: `docs/decisions.md` · architecture: `docs/architecture.md` · API: `docs/api.md` · deploy: `docs/deployment.md`

Tracker: GitHub Issues of `eternalvision/em-spotify-widget`. Branches: `feature/<issue number>-<slug>` from `main`, squash merge.

The global rules apply without exceptions: commit, push, PR and issues only on the owner's request; stop at the end of every phase.

## Gate before a commit

```bash
CI=true npm run check && npm run build
```

`check` runs the type check of every workspace (including `packages/widget/fixtures`), ESLint, Prettier and Vitest. `CI=true` makes the contract snapshot (`packages/widget/test/__snapshots__`) fail instead of being rewritten. The output must have no `ecmact:` warning.

## Boundaries

- The embedder contract does not change without the owner: the tag names of `widgetTags`, the observed attributes, the `--widget-*` custom properties and the `data-part` / `data-*` hooks.
- One shadow root per widget is the only style boundary (D2, D3). Host styles stay inline on the host.
- Values that change per track or per keystroke go through custom properties in `style`, never into a styled template (D10, D19): the rule count must not grow.
- Effects that a widget starts are owned at the top level of its builder; pollers that never restart use `whileConnected` (`src/lib/common.ts`).
- `packages/worker/.dev.vars` holds the refresh token and is git-ignored. Never read or print it.
- Local servers: the widget dev server is on 5180, the Worker on 8790, the fixtures on 5190. Do not stop or restart servers you did not start.

## Conventions

- Imports through the package aliases (`#widget/*`, `#worker/*`, `#shared/*`, `@em-spotify/shared/*`), never relative across folders.
- Named arrow-const exports, no default exports, strict TypeScript, no `any`, no `eslint-disable`, no `@ts-expect-error`.
- A `computed` that derives a primitive from an object which is new on every poll takes `Object.is`, so an equal poll writes nothing to the DOM.
- Tests read widget parts through `host.shadowRoot`, never through library internals (class prefixes, `data-ecmact`).
- Comparing two builds in a browser: `npm run fixtures`, `npm run capture`, `npm run compare` (see `docs/architecture.md`).
