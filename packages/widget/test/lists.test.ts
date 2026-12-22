import { agoOf } from '@em-spotify/shared/lists';
import { listTexts } from '@em-spotify/shared/texts';
import type * as Ecmact from 'ecmact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '#widget/widget.ts';

/** One entry per `computed` the widgets create, counting how often its function runs. */
const computedRuns = vi.hoisted((): Array<{ count: number }> => []);

vi.mock('ecmact', async (importOriginal) => {
  const actual = await importOriginal<typeof Ecmact>();
  const computed: typeof actual.computed = (fn, equals) => {
    const runs = { count: 0 };
    computedRuns.push(runs);
    return actual.computed(() => {
      runs.count += 1;
      return fn();
    }, equals);
  };
  return { ...actual, computed };
});

const summary = (id: string, title: string) => ({
  id,
  title,
  artists: ['Artist'],
  album: 'Album',
  coverUrl: `https://img/${id}.jpg`,
  thumbUrl: null,
  url: `https://open.spotify.com/track/${id}`,
  durationMs: 185_000,
});

const artist = (id: string, name: string) => ({
  id,
  name,
  url: `https://open.spotify.com/artist/${id}`,
  imageUrl: `https://img/${id}.jpg`,
  genres: ['indie', 'pop', 'rock'],
  followers: 10,
});

const playlist = (id: string, name: string, tracks: number) => ({
  id,
  name,
  url: `https://open.spotify.com/playlist/${id}`,
  imageUrl: `https://img/${id}.jpg`,
  tracks,
});

const start = new Date('2026-12-06T12:00:00Z').getTime();
const minutes = (count: number): number => count * 60_000;

const fresh = (): Record<string, unknown> => ({
  '/api/recent': {
    fetchedAt: 1,
    items: [
      { track: summary('1', 'First'), playedAt: start - minutes(5) },
      { track: summary('2', 'Second'), playedAt: start - minutes(180) },
      { track: summary('3', 'Third'), playedAt: start - minutes(240) },
    ],
  },
  '/api/top-tracks': {
    fetchedAt: 1,
    items: [summary('1', 'One'), summary('2', 'Two')],
  },
  '/api/top-artists': {
    fetchedAt: 1,
    items: [artist('a1', 'Band')],
  },
  '/api/queue': { fetchedAt: 1, current: summary('now', 'Now'), next: [summary('7', 'Next one')] },
  '/api/playlists': {
    fetchedAt: 1,
    items: [playlist('p1', 'Focus', 24)],
  },
});

let routes = fresh();
let statuses: Record<string, number> = {};
let held: Record<string, Promise<void>> = {};

/** The fake api: the body of each path in `routes`, a status in `statuses`, a pause in `held`. */
const stubApi = () => {
  const fetchMock = vi.fn(async (input: unknown, _init?: unknown) => {
    const { pathname } = new URL(String(input));
    await held[pathname];
    const body = routes[pathname];
    const status = statuses[pathname] ?? (body === undefined ? 404 : 200);
    return status === 200 ? new Response(JSON.stringify(body)) : new Response('no', { status });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

/** Asks the poller of every list for an answer at once, as a tab that is shown again does. */
const poll = async () => {
  document.dispatchEvent(new Event('visibilitychange'));
  await settle();
};

const create = (tag: string, attributes: Record<string, string> = {}) => {
  const element = document.createElement(tag);
  element.setAttribute('api', 'https://api.test');
  Object.entries(attributes).forEach(([name, value]) => {
    element.setAttribute(name, value);
  });
  return element;
};

const make = async (tag: string, attributes: Record<string, string> = {}) => {
  const element = create(tag, attributes);
  document.body.append(element);
  await vi.waitFor(() => {
    expect(fetch).toHaveBeenCalled();
  });
  await settle();
  return element;
};

const rootOf = (element: Element): ShadowRoot => {
  if (!element.shadowRoot) {
    throw new Error('the widget has no shadow root');
  }
  return element.shadowRoot;
};

const all = (element: Element, name: string): HTMLElement[] => [
  ...rootOf(element).querySelectorAll<HTMLElement>(`[data-part="${name}"]`),
];

const texts = (element: Element, name: string): string[] =>
  all(element, name).map((item) => item.textContent);

const rowsOf = (element: Element): HTMLElement[] => all(element, 'row');

const imageOf = (row: Element): HTMLImageElement => {
  const image = row.querySelector('img');
  if (!image) {
    throw new Error('the row has no image');
  }
  return image;
};

/** The nodes of a row that must stay the same: the row, its image and the cell of each part. */
const nodesOf = (row: HTMLElement): Element[] => [
  row,
  imageOf(row),
  ...['rank', 'title', 'subtitle', 'meta'].flatMap((name) => [
    ...row.querySelectorAll(`[data-part="${name}"]`),
  ]),
];

const snapshotOf = (element: Element): Element[][] => rowsOf(element).map(nodesOf);

const expectSameNodes = (before: Element[][], after: Element[][]): void => {
  expect(after).toHaveLength(before.length);
  before.forEach((nodes, index) => {
    nodes.forEach((node, position) => {
      expect(after[index]?.[position]).toBe(node);
    });
  });
};

/** The rule of the class of the element, as the library inserted it (happy-dom drops some). */
const watchRules = () => {
  const spy = vi.spyOn(CSSStyleSheet.prototype, 'insertRule');
  return (node: Element | undefined): string => {
    const name = node?.getAttribute('class')?.split(' ').at(0) ?? '';
    return spy.mock.calls.map(([rule]) => rule).find((rule) => rule.startsWith(`.${name} `)) ?? '';
  };
};

/**
 * Clicks a row and tells whether the widget prevented the click. The click is stopped for good
 * afterwards, so that happy-dom does not follow the link.
 */
const clickPrevented = (element: Element, row: HTMLElement | undefined): boolean => {
  let prevented = false;
  const record = (event: Event) => {
    prevented = event.defaultPrevented;
    event.preventDefault();
  };
  rootOf(element).addEventListener('click', record);
  row?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  rootOf(element).removeEventListener('click', record);
  return prevented;
};

const warnings = () => vi.spyOn(console, 'warn').mockImplementation(() => undefined);

beforeEach(() => {
  routes = fresh();
  statuses = {};
  held = {};
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(start);
});

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('agoOf', () => {
  it('counts minutes, hours and days', () => {
    const now = Date.now();
    expect(agoOf(now - 5 * 60_000, now, 'en')).toBe('5 min. ago');
    expect(agoOf(now - 3 * 3_600_000, now, 'en')).toBe('3 hr. ago');
    expect(agoOf(now - 72 * 3_600_000, now, 'en')).toBe('3 days ago');
  });
});

describe('list widgets (AC-01)', () => {
  it('lists the recently played tracks with their time', async () => {
    stubApi();
    const element = await make('spotify-recent');
    expect(texts(element, 'heading-text')).toEqual(['Recently played']);
    expect(texts(element, 'title')).toEqual(['First', 'Second', 'Third']);
    expect(texts(element, 'subtitle')).toEqual(['Artist', 'Artist', 'Artist']);
    expect(texts(element, 'meta')[0]).toBe('5 min. ago');
  });

  it('shows only as many items as asked', async () => {
    stubApi();
    const element = await make('spotify-recent', { count: '2' });
    expect(texts(element, 'title')).toEqual(['First', 'Second']);
  });

  it('asks the api for the period and numbers the top tracks', async () => {
    const fetchMock = stubApi();
    const element = await make('spotify-top-tracks', { range: 'long' });
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('https://api.test/api/top-tracks?range=long');
    expect(texts(element, 'rank')).toEqual(['1', '2']);
    expect(texts(element, 'meta')).toEqual(['3:05', '3:05']);
  });

  it('shows the artists with their genres', async () => {
    stubApi();
    const element = await make('spotify-top-artists', { lang: 'ru' });
    expect(texts(element, 'heading-text')).toEqual(['Топ исполнителей']);
    expect(texts(element, 'title')).toEqual(['Band']);
    expect(texts(element, 'subtitle')).toEqual(['indie, pop']);
  });

  it('shows what plays next', async () => {
    stubApi();
    const element = await make('spotify-queue');
    expect(texts(element, 'heading-text')).toEqual(['Up next']);
    expect(texts(element, 'title')).toEqual(['Next one']);
  });

  it('shows the playlists with their size', async () => {
    stubApi();
    const element = await make('spotify-playlists');
    expect(texts(element, 'title')).toEqual(['Focus']);
    expect(texts(element, 'meta')).toEqual(['24 tracks']);
  });

  it('links the rows unless the link is off', async () => {
    stubApi();
    const linked = await make('spotify-top-tracks');
    expect(rowsOf(linked)[0]?.getAttribute('href')).toBe('https://open.spotify.com/track/1');
    const plain = await make('spotify-top-tracks', { link: 'false' });
    expect(rowsOf(plain)[0]?.getAttribute('href')).toBe('');
  });

  it('hides the parts it is told to hide', async () => {
    stubApi();
    const element = await make('spotify-recent', { hide: 'heading,artist' });
    const display = (name: string) => getComputedStyle(all(element, name)[0]).display;
    expect(display('heading')).toBe('none');
    expect(display('subtitle')).toBe('none');
    expect(display('title')).not.toBe('none');
  });

  it('says so when Spotify cannot be reached', async () => {
    stubApi();
    statuses['/api/recent'] = 502;
    const element = create('spotify-recent');
    document.body.append(element);
    await vi.waitFor(
      () => {
        expect(texts(element, 'message')[0]).toBe('Spotify is not available');
      },
      { timeout: 3000 },
    );
  });
});

const kinds = [
  { tag: 'spotify-recent', path: '/api/recent', rows: 3 },
  { tag: 'spotify-top-tracks', path: '/api/top-tracks', rows: 2 },
  { tag: 'spotify-top-artists', path: '/api/top-artists', rows: 1 },
  { tag: 'spotify-queue', path: '/api/queue', rows: 1 },
  { tag: 'spotify-playlists', path: '/api/playlists', rows: 1 },
];

describe('the structure of a list (AC-02)', () => {
  it('has no shadow root and no custom element inside its shadow root', async () => {
    stubApi();
    const element = await make('spotify-recent');
    const inside = [...rootOf(element).querySelectorAll('*')];
    expect(inside.length).toBeGreaterThan(20);
    expect(inside.filter((node) => node.shadowRoot !== null)).toEqual([]);
    expect(inside.filter((node) => node.localName.includes('-'))).toEqual([]);
  });
});

describe('stable rows (V04)', () => {
  it.each(kinds)(
    '<$tag> keeps every row and image node after an equal poll (AC-03)',
    async ({ tag, path, rows }) => {
      const fetchMock = stubApi();
      const element = await make(tag);
      const before = snapshotOf(element);
      expect(before).toHaveLength(rows);
      const calls = fetchMock.mock.calls.filter(([url]) => String(url).includes(path)).length;
      await poll();
      expect(fetchMock.mock.calls.filter(([url]) => String(url).includes(path)).length).toBe(
        calls + 1,
      );
      expectSameNodes(before, snapshotOf(element));
    },
  );

  it('recent: the age text changes in place when the clock moves on (AC-04)', async () => {
    stubApi();
    const element = await make('spotify-recent');
    const before = snapshotOf(element);
    expect(texts(element, 'meta')).toEqual(['5 min. ago', '3 hr. ago', '4 hr. ago']);
    vi.setSystemTime(start + minutes(10));
    await poll();
    expect(texts(element, 'meta')).toEqual(['15 min. ago', '3 hr. ago', '4 hr. ago']);
    expectSameNodes(before, snapshotOf(element));
  });

  it('recent: a new play on top adds one row and keeps the others (AC-04)', async () => {
    stubApi();
    const element = await make('spotify-recent');
    const before = snapshotOf(element);
    vi.setSystemTime(start + minutes(10));
    routes['/api/recent'] = {
      fetchedAt: 2,
      items: [
        { track: summary('0', 'Newest'), playedAt: start + minutes(9) },
        { track: summary('1', 'First'), playedAt: start - minutes(5) },
        { track: summary('2', 'Second'), playedAt: start - minutes(180) },
        { track: summary('3', 'Third'), playedAt: start - minutes(240) },
      ],
    };
    await poll();
    expect(texts(element, 'title')).toEqual(['Newest', 'First', 'Second', 'Third']);
    expect(texts(element, 'meta')).toEqual(['1 min. ago', '15 min. ago', '3 hr. ago', '4 hr. ago']);
    const after = snapshotOf(element);
    expectSameNodes(before, after.slice(1));
  });

  it('queue: the rows after the first track that played are the same nodes (AC-05)', async () => {
    routes['/api/queue'] = {
      fetchedAt: 1,
      current: summary('now', 'Now'),
      next: [summary('q1', 'One'), summary('q2', 'Two'), summary('q3', 'Three')],
    };
    stubApi();
    const element = await make('spotify-queue');
    const before = snapshotOf(element);
    routes['/api/queue'] = {
      fetchedAt: 2,
      current: summary('q1', 'One'),
      next: [summary('q2', 'Two'), summary('q3', 'Three')],
    };
    await poll();
    expect(texts(element, 'title')).toEqual(['Two', 'Three']);
    expectSameNodes(before.slice(1), snapshotOf(element));
    expect(rowsOf(element).map((row) => row.getAttribute('href'))).toEqual([
      'https://open.spotify.com/track/q2',
      'https://open.spotify.com/track/q3',
    ]);
  });

  it.each([
    {
      tag: 'spotify-top-tracks',
      path: '/api/top-tracks',
      item: summary,
      body: (items: unknown[]) => ({ fetchedAt: 2, items }),
    },
    {
      tag: 'spotify-top-artists',
      path: '/api/top-artists',
      item: artist,
      body: (items: unknown[]) => ({ fetchedAt: 2, items }),
    },
  ])(
    '<$tag>: an insert and a removal add and remove one row, the ranks change in place (AC-06)',
    async ({ tag, path, item, body }) => {
      routes[path] = body([item('x1', 'A'), item('x2', 'B'), item('x3', 'C')]);
      stubApi();
      const element = await make(tag);
      const before = snapshotOf(element);
      expect(texts(element, 'rank')).toEqual(['1', '2', '3']);
      routes[path] = body([item('x1', 'A'), item('x9', 'New'), item('x2', 'B'), item('x3', 'C')]);
      await poll();
      expect(texts(element, 'title')).toEqual(['A', 'New', 'B', 'C']);
      expect(texts(element, 'rank')).toEqual(['1', '2', '3', '4']);
      const inserted = snapshotOf(element);
      expectSameNodes(
        [before[0] ?? [], ...before.slice(1)],
        [inserted[0] ?? [], ...inserted.slice(2)],
      );
      routes[path] = body([item('x1', 'A'), item('x3', 'C')]);
      await poll();
      expect(texts(element, 'title')).toEqual(['A', 'C']);
      expect(texts(element, 'rank')).toEqual(['1', '2']);
      const removed = snapshotOf(element);
      expectSameNodes([before[0] ?? [], before[2] ?? []], removed);
    },
  );

  it('stops running the computeds of a row that has left', async () => {
    stubApi();
    const element = await make('spotify-recent');
    const known = computedRuns.length;
    routes['/api/recent'] = {
      fetchedAt: 2,
      items: [
        { track: summary('0', 'Newest'), playedAt: start - minutes(1) },
        { track: summary('1', 'First'), playedAt: start - minutes(5) },
      ],
    };
    await poll();
    // the only computeds made by this poll belong to the new row: rank, subtitle, meta
    const ofNewRow = computedRuns.slice(known);
    expect(ofNewRow).toHaveLength(3);
    const runs = () => ofNewRow.map(({ count }) => count);
    expect(runs().every((count) => count > 0)).toBe(true);

    routes['/api/recent'] = {
      fetchedAt: 3,
      items: [{ track: summary('1', 'First'), playedAt: start - minutes(5) }],
    };
    await poll();
    expect(texts(element, 'title')).toEqual(['First']);
    const atRemoval = runs();

    element.setAttribute('hide', 'artist,meta');
    await settle();
    expect(getComputedStyle(all(element, 'subtitle')[0]).display).toBe('none');
    expect(getComputedStyle(all(element, 'meta')[0]).display).toBe('none');
    expect(runs()).toEqual(atRemoval);
  });

  it('playlists: the meta text changes on the same nodes when the size changes (AC-07)', async () => {
    stubApi();
    const element = await make('spotify-playlists');
    const before = snapshotOf(element);
    routes['/api/playlists'] = { fetchedAt: 2, items: [playlist('p1', 'Focus', 25)] };
    await poll();
    expect(texts(element, 'meta')).toEqual(['25 tracks']);
    expectSameNodes(before, snapshotOf(element));
  });

  it('keeps the rows while the link is switched and `hide` or `count` change (AC-08)', async () => {
    const ruleOf = watchRules();
    stubApi();
    const element = await make('spotify-recent');
    const before = snapshotOf(element);
    expect(rowsOf(element)[0]?.getAttribute('href')).toBe('https://open.spotify.com/track/1');
    expect(ruleOf(rowsOf(element)[0])).toContain('cursor: pointer');
    element.setAttribute('link', 'false');
    await settle();
    expect(rowsOf(element).map((row) => row.getAttribute('href'))).toEqual(['', '', '']);
    expect(ruleOf(rowsOf(element)[0])).toContain('cursor: default');
    expect(clickPrevented(element, rowsOf(element)[0])).toBe(true);
    element.removeAttribute('link');
    await settle();
    expect(rowsOf(element)[0]?.getAttribute('href')).toBe('https://open.spotify.com/track/1');
    expect(ruleOf(rowsOf(element)[0])).toContain('cursor: pointer');
    expect(clickPrevented(element, rowsOf(element)[0])).toBe(false);
    expectSameNodes(before, snapshotOf(element));

    element.setAttribute('hide', 'cover,meta');
    await settle();
    expect(getComputedStyle(all(element, 'cover')[0]).display).toBe('none');
    expectSameNodes(before, snapshotOf(element));

    element.setAttribute('count', '2');
    await settle();
    expect(texts(element, 'title')).toEqual(['First', 'Second']);
    expectSameNodes(before.slice(0, 2), snapshotOf(element));
  });

  it('renders and keeps both rows of a track that is in the list twice (AC-09)', async () => {
    const warn = warnings();
    // addresses that no other test uses: the library logs a warning only once per message
    const twice = summary('twice-9f3a', 'Twice');
    routes['/api/recent'] = {
      fetchedAt: 1,
      items: [
        { track: twice, playedAt: start - minutes(5) },
        { track: summary('other-9f3a', 'Other'), playedAt: start - minutes(60) },
        { track: twice, playedAt: start - minutes(120) },
      ],
    };
    stubApi();
    const element = await make('spotify-recent');
    expect(texts(element, 'title')).toEqual(['Twice', 'Other', 'Twice']);
    const before = snapshotOf(element);
    await poll();
    expectSameNodes(before, snapshotOf(element));
    expect(before[0]?.[0]).not.toBe(before[2]?.[0]);
    expect(warn.mock.calls.map(([message]) => String(message)).join('\n')).not.toContain(
      'duplicate key',
    );
  });
});

describe('the query and the poller (AC-10)', () => {
  it('empties the list, asks the new address at once and leaves one poller', async () => {
    const fetchMock = stubApi();
    const element = await make('spotify-top-tracks', { range: 'long' });
    expect(rowsOf(element)).toHaveLength(2);
    let release: (() => void) | undefined;
    held['/api/top-tracks'] = new Promise<void>((resolve) => {
      release = resolve;
    });
    element.setAttribute('range', 'short');
    await vi.waitFor(() => {
      expect(fetchMock.mock.calls.at(-1)?.[0]).toBe('https://api.test/api/top-tracks?range=short');
    });
    expect(rowsOf(element)).toHaveLength(0);
    release?.();
    held = {};
    await settle();
    expect(rowsOf(element)).toHaveLength(2);
    const calls = fetchMock.mock.calls.length;
    await poll();
    expect(fetchMock).toHaveBeenCalledTimes(calls + 1);
    expect(String(fetchMock.mock.calls.at(-1)?.[0])).toBe(
      'https://api.test/api/top-tracks?range=short',
    );
  });

  it('does not restart the poller when only the count changes', async () => {
    const fetchMock = stubApi();
    const element = await make('spotify-top-tracks');
    const calls = fetchMock.mock.calls.length;
    element.setAttribute('count', '1');
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(calls);
    expect(rowsOf(element)).toHaveLength(1);
  });
});

describe('errors and empty lists (AC-11)', () => {
  it('shows the unavailable text and no rows, then the rows when the answer is good', async () => {
    stubApi();
    statuses['/api/recent'] = 502;
    const element = create('spotify-recent');
    document.body.append(element);
    await vi.waitFor(
      () => {
        expect(texts(element, 'message')[0]).toBe(listTexts.en.unavailable);
      },
      { timeout: 3000 },
    );
    expect(rowsOf(element)).toHaveLength(0);
    statuses = {};
    await poll();
    expect(texts(element, 'message')[0]).toBe('');
    expect(texts(element, 'title')).toEqual(['First', 'Second', 'Third']);
  });

  it('shows the empty text for an empty list, then the rows', async () => {
    routes['/api/playlists'] = { fetchedAt: 1, items: [] };
    stubApi();
    const element = await make('spotify-playlists');
    expect(texts(element, 'message')[0]).toBe(listTexts.en.empty);
    expect(rowsOf(element)).toHaveLength(0);
    routes['/api/playlists'] = { fetchedAt: 2, items: [playlist('p1', 'Focus', 24)] };
    await poll();
    expect(texts(element, 'message')[0]).toBe('');
    expect(texts(element, 'title')).toEqual(['Focus']);
  });
});

describe('what a list starts (AC-12)', () => {
  it('asks nothing after it leaves and starts one poller when it returns', async () => {
    const fetchMock = stubApi();
    const element = await make('spotify-recent');
    const calls = fetchMock.mock.calls.length;
    element.remove();
    await Promise.resolve();
    await poll();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(fetchMock).toHaveBeenCalledTimes(calls);
    document.body.append(element);
    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(calls + 1);
    });
    await settle();
    await poll();
    expect(fetchMock).toHaveBeenCalledTimes(calls + 2);
  });
});
