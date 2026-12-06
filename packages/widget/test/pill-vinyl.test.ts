import { accentOfPixels } from '@em-spotify/shared/cover-color';
import { barTimings } from '@em-spotify/shared/equalizer';
import type { Track } from '@em-spotify/shared/types';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import '#widget/widget.ts';
import { pillRadius } from '#widget/pill/pill.ts';

const track: Track = {
  id: 't1',
  title: 'Song',
  artists: ['A', 'B'],
  album: 'Album',
  coverUrl: 'https://img/cover.jpg',
  thumbUrl: null,
  url: 'https://open.spotify.com/track/t1',
  durationMs: 200_000,
  progressMs: 50_000,
};

const trackOf = (index: number): Track => ({
  ...track,
  id: `t${index}`,
  url: `https://open.spotify.com/track/t${index}`,
  coverUrl: `https://img/cover-${index}.jpg`,
  thumbUrl: `https://img/thumb-${index}.jpg`,
});

const playing = (body: Track) => ({ state: 'playing', fetchedAt: 1, track: body });

interface Api {
  body: unknown;
  fail: boolean;
  held: boolean;
  inFlight: number;
}

/** Stubs `fetch`. `held` keeps a request open until it is aborted, `fail` rejects it. */
const stubApi = (body: unknown) => {
  const api: Api = { body, fail: false, held: false, inFlight: 0 };
  const fetchMock = vi.fn(
    (_input: unknown, init?: RequestInit) =>
      new Promise<Response>((resolve, reject) => {
        if (api.fail) {
          reject(new TypeError('network'));
          return;
        }
        if (api.held) {
          api.inFlight += 1;
          init?.signal?.addEventListener('abort', () => {
            api.inFlight -= 1;
            reject(new DOMException('aborted', 'AbortError'));
          });
          return;
        }
        resolve(new Response(JSON.stringify(api.body)));
      }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return { api, fetchMock };
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const microtask = () => Promise.resolve();

/** Asks the poller of every widget for an answer at once, as a tab that is shown again does. */
const poll = async () => {
  document.dispatchEvent(new Event('visibilitychange'));
  await settle();
};

/**
 * Polls again with the same answer and a later `progressMs`, and returns what the observer saw in
 * the shadow root, as the parts that were written. `allowed` are the parts that follow the time.
 */
const writesOfEqualPoll = async (
  element: Element,
  api: { body: unknown },
  allowed: string[],
): Promise<string[]> => {
  const written: string[] = [];
  const observer = new MutationObserver((records) => {
    records.forEach((record) => {
      const target = record.target instanceof Element ? record.target : record.target.parentElement;
      const name = target?.closest('[data-part]')?.getAttribute('data-part') ?? target?.localName;
      const own = target?.getAttribute('data-part') ?? name ?? '';
      if (!allowed.includes(own) && !allowed.includes(name ?? '')) {
        written.push(`${record.type}:${name}:${record.attributeName ?? ''}`);
      }
    });
  });
  observer.observe(rootOf(element), {
    attributes: true,
    characterData: true,
    childList: true,
    subtree: true,
  });
  const body = api.body as { track: Track };
  api.body = { ...body, track: { ...body.track, progressMs: body.track.progressMs + 1000 } };
  await poll();
  await settle();
  observer.disconnect();
  return written;
};

const make = async (tag: string, attributes: Record<string, string> = {}) => {
  const element = document.createElement(tag);
  element.setAttribute('api', 'https://api.test');
  Object.entries(attributes).forEach(([name, value]) => {
    element.setAttribute(name, value);
  });
  document.body.append(element);
  await vi.waitFor(() => {
    expect(fetch).toHaveBeenCalled();
  });
  await new Promise((resolve) => setTimeout(resolve, 30));
  return element;
};

const rootOf = (element: Element): ShadowRoot => {
  if (!element.shadowRoot) {
    throw new Error('the widget has no shadow root');
  }
  return element.shadowRoot;
};

const part = (element: Element, name: string): HTMLElement | undefined =>
  rootOf(element).querySelector<HTMLElement>(`[data-part="${name}"]`) ?? undefined;

/**
 * Every rule that was put into a stylesheet, as the library wrote it. happy-dom drops the rules
 * that have nested blocks from `cssRules`, so the text is recorded when it is inserted.
 */
const watchRules = (): (() => string[]) => {
  const spy = vi.spyOn(CSSStyleSheet.prototype, 'insertRule');
  return () => spy.mock.calls.map(([rule]) => rule);
};

/** The rule of the class that the element has now. */
const ruleOf = (inserted: () => string[], node: Element | undefined): string => {
  const name = node?.getAttribute('class')?.split(' ').at(0) ?? '';
  return inserted().find((rule) => rule.startsWith(`.${name} `)) ?? '';
};

const custom = (element: Element, name: string): string =>
  part(element, 'card')?.style.getPropertyValue(name) ?? '';

/** Counts the timers and the frames that are alive. */
const watchTasks = () => {
  const timers = new Set<unknown>();
  const frames = new Set<unknown>();
  let requested = 0;
  const { setTimeout: setTimer, clearTimeout: clearTimer } = globalThis;
  const { requestAnimationFrame: request, cancelAnimationFrame: cancel } = globalThis;
  vi.stubGlobal('setTimeout', (handler: () => void, delay?: number) => {
    const id = setTimer(() => {
      timers.delete(id);
      handler();
    }, delay);
    timers.add(id);
    return id;
  });
  vi.stubGlobal('clearTimeout', (id: Parameters<typeof clearTimer>[0]) => {
    timers.delete(id);
    clearTimer(id);
  });
  vi.stubGlobal('requestAnimationFrame', (handler: FrameRequestCallback) => {
    requested += 1;
    const id = request((time) => {
      frames.delete(id);
      handler(time);
    });
    frames.add(id);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => {
    frames.delete(id);
    cancel(id);
  });
  return { timers, frames, requested: () => requested };
};

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('<spotify-pill>', () => {
  it('shows the track in one row (AC-01)', async () => {
    stubApi({ state: 'playing', fetchedAt: 1, track });
    const element = await make('spotify-pill');
    expect(part(element, 'title')?.textContent).toBe('Song');
    expect(part(element, 'artist')?.textContent).toBe('A, B');
    expect(part(element, 'card')?.dataset.state).toBe('playing');
    expect(part(element, 'card')?.getAttribute('href')).toBe(track.url);
  });

  it('shows the idle text when nothing plays (AC-01)', async () => {
    stubApi({ state: 'idle', fetchedAt: 1, track: null });
    const element = await make('spotify-pill', { lang: 'cs' });
    expect(part(element, 'title')?.textContent).toBe('Nic nehraje');
  });

  it('rounds fully unless a radius is given (AC-01)', () => {
    expect(pillRadius(false, 18)).toBe(999);
    expect(pillRadius(true, 8)).toBe(8);
  });

  it('gives the meter 9 bars with the timings of the track, moving only while playing (AC-03)', async () => {
    const inserted = watchRules();
    const { api } = stubApi(playing(track));
    const element = await make('spotify-pill');
    const bars = [...(part(element, 'equalizer')?.children ?? [])].map((bar) => bar as HTMLElement);
    const timings = barTimings('t1', 9);
    expect(bars).toHaveLength(9);
    bars.forEach((bar, index) => {
      expect(bar.style.getPropertyValue('--d')).toBe(`${timings[index]?.duration}s`);
      expect(bar.style.getPropertyValue('--delay')).toBe(`${timings[index]?.delay}s`);
      expect(bar.style.getPropertyValue('--lo')).toBe(String(timings[index]?.low));
      expect(bar.style.getPropertyValue('--hi')).toBe(String(timings[index]?.high));
    });
    const swaying = () => /animation: em-\w+ var\(--d/.test(ruleOf(inserted, bars[0]));
    expect(swaying()).toBe(true);
    api.body = { state: 'paused', fetchedAt: 1, track };
    await poll();
    expect(swaying()).toBe(false);
    api.body = playing(trackOf(2));
    await poll();
    const next = barTimings('t2', 9);
    expect(bars[3]?.style.getPropertyValue('--d')).toBe(`${next[3]?.duration}s`);
    expect(swaying()).toBe(true);
  });

  it('is fully round without a radius and takes the radius that is given (AC-04)', async () => {
    const inserted = watchRules();
    stubApi(playing(track));
    const round = await make('spotify-pill');
    expect(ruleOf(inserted, part(round, 'card'))).toContain('--widget-radius, 999px');
    const small = await make('spotify-pill', { radius: '8' });
    expect(ruleOf(inserted, part(small, 'card'))).toContain('--widget-radius, 8px');
    // an empty attribute is given, and parseOptions turns '' into the default of 18
    const empty = await make('spotify-pill', { radius: '' });
    expect(ruleOf(inserted, part(empty, 'card'))).toContain('--widget-radius, 18px');
  });

  it('follows a radius that is set and removed (AC-04)', async () => {
    const inserted = watchRules();
    stubApi(playing(track));
    const element = await make('spotify-pill');
    element.setAttribute('radius', '8');
    await settle();
    expect(ruleOf(inserted, part(element, 'card'))).toContain('--widget-radius, 8px');
    element.removeAttribute('radius');
    await settle();
    expect(ruleOf(inserted, part(element, 'card'))).toContain('--widget-radius, 999px');
  });
});

describe('<spotify-vinyl>', () => {
  it('shows the record with the track under it (AC-01)', async () => {
    stubApi({ state: 'playing', fetchedAt: 1, track });
    const element = await make('spotify-vinyl');
    expect(part(element, 'title')?.textContent).toBe('Song');
    expect(part(element, 'artist')?.textContent).toBe('A, B');
    expect(part(element, 'label-text')?.textContent).toBe('Now playing on');
    expect(part(element, 'card')?.dataset.state).toBe('playing');
  });

  it('shows the idle text when nothing plays (AC-01)', async () => {
    stubApi({ state: 'idle', fetchedAt: 1, track: null });
    const element = await make('spotify-vinyl');
    expect(part(element, 'card')?.dataset.state).toBe('idle');
    expect(part(element, 'label-text')?.textContent).toBe('Not playing');
  });

  it('turns the record while playing, pauses it while paused and has none while idle (AC-03)', async () => {
    const inserted = watchRules();
    const { api } = stubApi(playing(track));
    const element = await make('spotify-vinyl');
    const rule = () => ruleOf(inserted, part(element, 'record'));
    expect(rule()).toMatch(/animation: em-\w+ 9s linear infinite/);
    expect(rule()).toContain('animation-play-state: running');
    api.body = { state: 'paused', fetchedAt: 1, track };
    await poll();
    expect(rule()).toMatch(/animation: em-\w+ 9s linear infinite/);
    expect(rule()).toContain('animation-play-state: paused');
    api.body = { state: 'idle', fetchedAt: 1, track: null };
    await poll();
    expect(rule()).not.toMatch(/animation: em-/);
    expect(rule()).toContain('display: none');
  });
});

describe.each([
  ['spotify-vinyl', 'record'],
  ['spotify-pill', 'equalizer'],
])('<%s>', (tag, motion) => {
  it('has no shadow root and no custom element inside its shadow root (AC-02)', async () => {
    stubApi(playing(track));
    const element = await make(tag);
    const inside = [...rootOf(element).querySelectorAll('*')];
    expect(inside.length).toBeGreaterThan(8);
    expect(inside.filter((node) => node.shadowRoot !== null)).toEqual([]);
    expect(inside.filter((node) => node.localName.includes('-'))).toEqual([]);
    expect(part(element, motion)).toBeDefined();
  });

  describe('the colors from the cover', () => {
    const pixels = (red: number, green: number, blue: number): Uint8ClampedArray => {
      const data = new Uint8ClampedArray(16 * 16 * 4);
      for (let index = 0; index < data.length; index += 4) {
        data.set([red, green, blue, 255], index);
      }
      return data;
    };
    let createSpy: MockInstance<Document['createElement']>;
    let next = pixels(255, 0, 0);

    // the images the accent reader created, as against the one of the cover
    const readers = (): HTMLImageElement[] =>
      createSpy.mock.results.flatMap(({ value }) =>
        value instanceof HTMLImageElement && value.getAttribute('crossorigin') === 'anonymous'
          ? [value]
          : [],
      );
    const finish = async (index: number, colors: Uint8ClampedArray) => {
      next = colors;
      readers()[index]?.dispatchEvent(new Event('load'));
      await settle();
    };

    let inserted: () => string[] = () => [];

    beforeEach(() => {
      inserted = watchRules();
      next = pixels(255, 0, 0);
      createSpy = vi.spyOn(document, 'createElement');
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
        () =>
          ({
            drawImage: () => undefined,
            getImageData: () => ({ data: next }),
          }) as unknown as CanvasRenderingContext2D,
      );
    });

    it('takes the accent of the small image as custom properties, the theme when it cannot be read (AC-05)', async () => {
      const { api } = stubApi(playing(trackOf(1)));
      const element = await make(tag, { 'cover-colors': '' });
      expect(readers().map((image) => image.getAttribute('src'))).toEqual([
        'https://img/thumb-1.jpg',
      ]);
      expect(custom(element, '--_accent')).toBe('#1db954');
      await finish(0, pixels(255, 0, 0));
      const red = accentOfPixels(pixels(255, 0, 0));
      expect(custom(element, '--_accent')).toBe(red);
      if (tag === 'spotify-pill') {
        expect(custom(element, '--_bars')).toBe(red);
      }
      expect(element.style.cssText).not.toContain('--');
      const text = inserted().join('\n');
      expect(text).toContain('var(--widget-accent, var(--_accent))');
      expect(text).not.toMatch(/--widget-(accent|bars|progress), #/);

      // error case: the second cover cannot be read
      api.body = playing(trackOf(2));
      await poll();
      readers()[1]?.dispatchEvent(new Event('error'));
      await settle();
      expect(custom(element, '--_accent')).toBe('#1db954');
    });

    it('keeps the number of rules while tracks change (AC-06)', async () => {
      const { api } = stubApi(playing(trackOf(1)));
      await make(tag, { 'cover-colors': '' });
      await finish(0, pixels(10, 20, 30));
      const counts: number[] = [inserted().length];
      for (let index = 2; index <= 50; index += 1) {
        api.body = playing(trackOf(index));
        await poll();
        await finish(index - 1, pixels((index * 5) % 256, (index * 11) % 256, (index * 17) % 256));
        counts.push(inserted().length);
      }
      expect(readers()).toHaveLength(50);
      expect(new Set(counts.slice(1)).size).toBe(1);
      expect(counts.at(-1)).toBe(counts[1]);
    }, 20_000);
  });

  describe('what it starts (AC-07)', () => {
    it('stops everything when it leaves and starts clean when it returns', async () => {
      const tasks = watchTasks();
      const { api, fetchMock } = stubApi(playing(trackOf(1)));
      const element = await make(tag);
      // the timer of the poll, and no frame loop
      expect(tasks.timers.size).toBe(1);
      expect(tasks.frames.size).toBe(0);
      const calls = fetchMock.mock.calls.length;
      const remove = vi.spyOn(document, 'removeEventListener');
      api.held = true;
      document.dispatchEvent(new Event('visibilitychange'));
      await settle();
      expect(api.inFlight).toBe(1);
      element.remove();
      await microtask();
      expect(remove.mock.calls.map(([type]) => type)).toContain('visibilitychange');
      // the abort of the request in flight settles it, which clears its own timeout of 5 s
      await settle();
      expect(api.inFlight).toBe(0);
      expect(tasks.timers.size).toBe(0);
      expect(tasks.frames.size).toBe(0);
      expect(tasks.requested()).toBe(0);
      const afterRemoval = fetchMock.mock.calls.length;
      expect(afterRemoval).toBe(calls + 1);
      // no effect runs again: the host styles and the content stay as they were
      const width = element.style.width;
      element.setAttribute('width', '500');
      element.setAttribute('lang', 'cs');
      api.held = false;
      await poll();
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(element.style.width).toBe(width);
      expect(element.shadowRoot?.childNodes.length).toBe(0);
      expect(fetchMock).toHaveBeenCalledTimes(afterRemoval);
      expect(tasks.timers.size).toBe(0);
      expect(tasks.requested()).toBe(0);

      // put back: transparent until the answer, then exactly one poller
      element.removeAttribute('width');
      document.body.append(element);
      expect(element.style.opacity).toBe('0');
      await vi.waitFor(() => {
        expect(element.style.opacity).toBe('1');
      });
      expect(fetchMock).toHaveBeenCalledTimes(afterRemoval + 1);
      expect(tasks.timers.size).toBe(1);
      await poll();
      expect(fetchMock).toHaveBeenCalledTimes(afterRemoval + 2);
      expect(part(element, 'title')?.textContent).toBe('Song');
    });
  });
});

describe.each(['spotify-pill', 'spotify-vinyl'])('%s: an equal poll', (tag) => {
  it('writes nothing when the answer is the same and progressMs moved', async () => {
    const { api } = stubApi(playing(track));
    const element = await make(tag, { link: 'true' });
    expect(await writesOfEqualPoll(element, api, [])).toEqual([]);
  });
});
