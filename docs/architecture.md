# Architecture

The project is an npm workspaces monorepo. The front end is built on [ECMact](https://github.com/eternalvision/ecmact); the back end is one Cloudflare Worker.

```
Spotify Web API
      |  (refresh token in Worker secrets, access token in KV)
      v
Cloudflare Worker  ------------------------------+
  /api/*      JSON answers, cached for seconds     |
  /embed      a page that holds one widget         |  serves
  /card.svg   any widget as an image               |
  /open       a redirect to what plays now         |
  /           the configurator, /widget.js         v
      ^                                    packages/widget (dist)
      |  fetch every `refresh` seconds
<spotify-widget>, <spotify-recent>, ...   (custom elements on any site)
```

## Packages

| Package           | Role                                                                                           |
| ----------------- | ---------------------------------------------------------------------------------------------- |
| `packages/shared` | Code both sides need: options and their parsing, palettes, texts, waveform timings, API types. |
| `packages/worker` | The Worker, the Spotify client, the SVG renderer and the token script.                         |
| `packages/widget` | The ECMact widgets, built to one `widget.js`, and the configurator page.                       |

Imports inside a package use its own alias (`#shared/*`, `#worker/*`, `#widget/*`); other packages are imported by name (`@em-spotify/shared/options`). Tests live in a `test` folder of each package.

## One set of options, three outputs

`packages/shared/src/options.ts` is the single definition of every option: its name, its allowed values, its limits and its default. `parseOptions` reads them from anything that can give a string by name, so the same code serves:

- the attributes of a custom element (`<spotify-widget theme="light">`),
- the query of `/embed` and `/card.svg`,
- the configurator, which builds the snippets from the same names.

Bad values fall back to defaults and numbers are clamped, so an address typed by hand never breaks a widget.

`palette.ts` turns the options into colors (theme, then colors from the cover, then explicit colors). `equalizer.ts` gives every track its own set of bar timings. Both are used by the widget and by the SVG renderer, which is what keeps the script, the iframe and the image looking and moving the same.

## The widgets

Each widget is a custom element made with `defineWidget`. Its attributes are read raw from the host element (`lib/props.ts` gives one reader that also makes the calling `computed` follow the attribute), and `parseOptions` turns them into one `computed` options object. Everything below reacts to that object, so changing an attribute on a live page updates the widget without a reload.

- **Data.** `lib/poller.ts` polls the Worker with `createHttp` (timeout, one retry, cancellation). It pauses while the tab is hidden and resumes at once when it is shown. List widgets share `lib/live.ts`, which keeps the data and a `failed` flag as signals; rows are kept by `each` under the key `<url>#<n>`; the rank, the subtitle and the meta text are signals inside a row, and `link` is one `linked` signal shared by the rows of the widget, so a poll with an equal answer keeps the same nodes. Values derived from the track compare with `Object.is`, so an equal poll writes only the progress.
- **State.** The now playing widgets keep their state in a `createStore` (`lib/player.ts`); the markup reads its value and calls its actions from the store itself.
- **Lifetime.** A resource that never restarts (the poller of a now playing widget, the frame loop, the stop of the track-change timer) is started with `whileConnected` in `lib/common.ts`: an `effect` owned by the widget, so it stops when the element leaves the page and starts clean when it is put back. What must restart or follows a signal (the poller of a list, which follows its query; the cover accent; the effect that runs the track change and so owns its timer) is an effect created at the top level of the builder, so it is owned by the widget as well and stops with it.
- **Styles.** Parts are `styled` elements. `ThemeProvider` carries the resolved palette, radius, padding, gap and font, so a template reads `theme.accent`. Values that follow the track (the colors taken from the cover and the cover address behind the card) are internal custom properties set on the root part, so the number of CSS rules does not grow while a widget plays. A page can still override the look with `--widget-*` custom properties.
- **Layout.** One shadow root per widget; `tags` and `styled` elements are plain elements inside it, with no host of their own. The widget sets its own display, width, max width, opacity and transition inline on the host element. Selectors of a page do not reach into the shadow root; inherited properties (`text-align`, `letter-spacing`, `text-transform`, `line-height`) still cross it.
- **Fade in.** A widget stays transparent until the first answer (or the first failure) arrives, so it never flashes "Not playing" while it loads.

### The now playing card

- The waveform is 40 bars. Each bar has its own endless CSS animation (`@keyframes` with custom properties set per track from `barTimings`), so the cycle is the same whether it is drawn by the widget or by the SVG.
- The bars are also the progress. A frame loop lights the played ones and updates the listening bar and the times between polls; the next poll only corrects the position. `wave-progress` and `progress` are separate parts of `hide`: the first lights every bar, the second removes the listening bar and the times.
- Three layouts: `vertical`, `horizontal` and `square`. In the square one the cover is absolute and fills the card, a `Scrim` layer fades the card background over its top and bottom, the status row is pinned to the top and the text sits at the bottom. It applies only while a track is known, so the idle card stays compact. `cover-blur` and `cover-bleed` do not apply to it.
- Track change (`lib/swap.ts`): when the track id changes, the text rows rise in one after another (Web Animations API, skipped with `prefers-reduced-motion`), the backdrop fades in, and a ghost copy of the previous cover is laid over the new one and fades out, which is a cross-fade.
- `cover-colors` reads the small cover image (`thumbUrl`, else `coverUrl`) on a canvas (`lib/cover-color.ts`) and takes an accent with the shared `accentOfPixels`. The Worker uses the same function on the decoded JPEG for the image.
- `cover-blur` and `cover-bleed` are plain styled-component states: a blurred backdrop layer and a zero-padding card with the spacing moved to the body.

## The Worker

- **Routes.** `/api/*` returns JSON with CORS, `/embed` returns a page with the widget named in the query, `/card.svg` returns the image, `/open` redirects to the Spotify page of what plays now. Everything else is served from the built widget package (assets binding).
- **Spotify access.** `spotify/token.ts` refreshes the access token with PKCE (no client secret) and keeps the access token and the rotated refresh token in KV. A token is ignored when the refresh token secret changed, so replacing the secret takes effect at once.
- **Caching.** `cache.ts` caches parsed answers in the Cache API for a few seconds up to ten minutes, depending on the data. Cached now playing answers move the progress forward by the age of the cache.
- **Mock mode.** With `MOCK=true` every endpoint returns generated data, so the whole stack runs without Spotify keys.
- **The image.** `card/render.ts` picks the widget from `widget=` and loads its data; `card/svg.ts` draws the now playing card and `card/widgets.ts` the vinyl, the pill, the lists and the profile (the list rows come from `@em-spotify/shared/lists`, the same code the elements use). Each is drawn as SVG text, laid out to match the widget (the same line heights, spacing and gaps). The cover is inlined as a data URI because an SVG used as an image cannot load other files. Animations are CSS inside the SVG. For `cover-colors` the Worker decodes the small cover with `jpeg-js`.
- **Elapsed time in the image.** An image cannot run script, so the elapsed time is drawn as digit strips (`rolling` in `svg.ts`): a nested `<svg>` clips one digit and a `steps()` animation with a negative delay moves the strip to the right digit and on every second, ten seconds and minute. A plain text copy is shown under `prefers-reduced-motion`.
- **Text width.** `fitText` in `card/xml.ts` measures a title with a table of glyph widths (Arial metrics, a little wider for bold) instead of one average width.
- **Square layout.** `squareCard` places the cover over the whole card with a gradient, pins the status row to the top and stacks the text from the bottom; its height is the width unless the text needs more.

## The configurator

`packages/widget/src/configurator` is an ECMact page with its own controls: a select, a slider, switches and chips, tabs, a text field on `contenteditable` and a color field with presets. None of them is a native form element; they carry ARIA roles and work with the keyboard. `support.ts` says which options each widget understands, and the snippets (`snippets.ts`) only contain those.

## Checks

`npm run check` runs typecheck, ESLint, Prettier and all Vitest suites (the widget in happy-dom, the Worker and the shared package in Node). The Worker tests stub `fetch` for Spotify and use a small in-memory KV.

### Comparing two builds

`packages/widget/fixtures` holds fixture pages with a frozen clock, hostile stylesheets and two scripts: `npm run capture` drives the Shuriken browser pane and writes a JSON capture (boxes and computed styles of every part) and a screenshot per scenario, and `npm run compare` compares two folders of captures. `npm run fixtures` serves the pages on port 5190 from the git-ignored `.compare.local/`; the 2.x baseline lives in the ignored `.baseline.local/`. The result of the migration comparison is `docs/sessions/06122026-Ecmact3Migration/comparison-report.html`.
