import { type WidgetName, widgetTags } from '@em-spotify/shared/widgets';

/** Sample data for the build comparison. Every value is made up for the fixtures. */

export const frozenNow = 1_700_000_000_000;
export const frozenPerformance = 1000;
const cover = '/cover.svg';

const track = (index: number, progressMs = 61_000) => ({
  id: `sample-track-${index}`,
  title: `Sample track ${index}`,
  artists: ['Sample Artist', `Guest ${index}`],
  album: `Sample album ${index}`,
  coverUrl: cover,
  thumbUrl: cover,
  url: `https://example.test/track/${index}`,
  durationMs: 215_000 + index * 1000,
  progressMs,
});

const summary = (index: number) => {
  const full = track(index);
  return {
    id: full.id,
    title: full.title,
    artists: full.artists,
    album: full.album,
    coverUrl: full.coverUrl,
    thumbUrl: full.thumbUrl,
    url: full.url,
    durationMs: full.durationMs,
  };
};

const range = (count: number): number[] => Array.from({ length: count }, (_, index) => index + 1);

export interface Answer {
  status: number;
  body?: unknown;
}

export type Answers = Partial<Record<string, Answer>>;

export const playing = (index = 1): Answers => ({
  '/api/now-playing': {
    status: 200,
    body: { state: 'playing', fetchedAt: frozenNow, track: track(index) },
  },
});
const paused: Answers = {
  '/api/now-playing': {
    status: 200,
    body: { state: 'paused', fetchedAt: frozenNow, track: track(2, 90_000) },
  },
};
const idle: Answers = {
  '/api/now-playing': { status: 200, body: { state: 'idle', fetchedAt: frozenNow, track: null } },
};
const failing = (path: string): Answers => ({ [path]: { status: 502 } });

const listAnswers = (path: string, body: unknown): Answers => ({ [path]: { status: 200, body } });

export const recentAnswer = (): unknown => ({
  fetchedAt: frozenNow,
  items: range(6).map((index) => ({
    track: summary(index),
    playedAt: frozenNow - index * 7 * 60_000,
  })),
});

const lists = {
  recent: listAnswers('/api/recent', recentAnswer()),
  'top-tracks': listAnswers('/api/top-tracks', {
    fetchedAt: frozenNow,
    items: range(6).map(summary),
  }),
  'top-artists': listAnswers('/api/top-artists', {
    fetchedAt: frozenNow,
    items: range(6).map((index) => ({
      id: `sample-artist-${index}`,
      name: `Sample artist ${index}`,
      imageUrl: cover,
      url: `https://example.test/artist/${index}`,
      genres: ['sample pop', 'sample rock', 'sample jazz'],
      followers: 1000 * index,
    })),
  }),
  queue: listAnswers('/api/queue', {
    fetchedAt: frozenNow,
    current: summary(1),
    next: range(6).map((index) => summary(index + 1)),
  }),
  playlists: listAnswers('/api/playlists', {
    fetchedAt: frozenNow,
    items: range(6).map((index) => ({
      id: `sample-playlist-${index}`,
      name: `Sample playlist ${index}`,
      imageUrl: cover,
      url: `https://example.test/playlist/${index}`,
      tracks: 10 * index,
    })),
  }),
};

export const profileAnswers: Answers = listAnswers('/api/profile', {
  id: 'sample-user',
  name: 'Sample User',
  imageUrl: cover,
  url: 'https://example.test/user',
  followers: 12_345,
  fetchedAt: frozenNow,
});

export const widgetVars = {
  '--widget-bg': '#202040',
  '--widget-text': '#f0f0a0',
  '--widget-accent': '#ff00aa',
  '--widget-bars': '#00ccaa',
  '--widget-progress': '#aa66ff',
  '--widget-radius': '4px',
  '--widget-font': 'Georgia, serif',
};

export interface Scenario {
  id: string;
  widget: WidgetName;
  attributes: Record<string, string>;
  answers: Answers;
  /** Custom properties set inline on the host. */
  style?: Record<string, string>;
  /** In the contract snapshot of `data-part` values. */
  contract: boolean;
  /** New behaviour (V09): compared with the expected accent, not with the 2.x build. */
  newBehaviour?: boolean;
}

const scenario = (
  id: string,
  widget: WidgetName,
  attributes: Record<string, string>,
  answers: Answers,
  extra: Partial<Scenario> = {},
): Scenario => ({ id, widget, attributes, answers, contract: true, ...extra });

export const scenarios: Scenario[] = [
  scenario('N1', 'now-playing', {}, playing()),
  scenario('N2', 'now-playing', { layout: 'horizontal' }, paused),
  scenario('N3', 'now-playing', {}, idle),
  scenario('N4', 'now-playing', { layout: 'square' }, playing()),
  scenario('N5', 'now-playing', { 'cover-blur': '', 'cover-bleed': '' }, playing()),
  scenario(
    'N6',
    'now-playing',
    {
      theme: 'light',
      accent: 'ff5c5c',
      radius: '8',
      hide: 'album,progress',
      font: 'Georgia, serif',
    },
    playing(),
  ),
  scenario('N7', 'now-playing', {}, playing(), { style: widgetVars, contract: false }),
  scenario('N8', 'now-playing', { 'cover-colors': '' }, playing(), {
    contract: false,
    newBehaviour: true,
  }),
  scenario('V1', 'vinyl', {}, playing()),
  scenario('V2', 'vinyl', {}, idle),
  scenario('P1', 'pill', {}, playing()),
  scenario('P2', 'pill', { radius: '8' }, playing()),
  scenario('P3', 'pill', {}, idle),
  scenario('L1', 'recent', { count: '5' }, lists.recent),
  scenario('L2', 'top-tracks', { count: '5' }, lists['top-tracks']),
  scenario('L3', 'top-artists', { count: '5' }, lists['top-artists']),
  scenario('L4', 'queue', { count: '5' }, lists.queue),
  scenario('L5', 'playlists', { count: '5' }, lists.playlists),
  scenario(
    'L6',
    'queue',
    {},
    listAnswers('/api/queue', { fetchedAt: frozenNow, current: null, next: [] }),
  ),
  scenario('L7', 'recent', {}, failing('/api/recent')),
  scenario('F1', 'profile', {}, profileAnswers),
  scenario('F2', 'profile', {}, failing('/api/profile')),
];

export const tagOf = (scenario: Scenario): string => widgetTags[scenario.widget];

export const configuratorScenarios = ['G1', 'G2', 'G3'] as const;

/** Every API answer the configurator preview may ask for. */
export const configuratorAnswers: Answers = {
  ...playing(),
  ...Object.values(lists).reduce<Answers>((all, answers) => ({ ...all, ...answers }), {}),
  ...profileAnswers,
};

export const hostileSheets = ['h1', 'h2', 'h3', 'h2host'] as const;
export type HostileSheet = (typeof hostileSheets)[number];
