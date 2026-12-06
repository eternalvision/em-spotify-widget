import { accentOfPixels } from '@em-spotify/shared/cover-color';
import { barTimings, equalizerBars } from '@em-spotify/shared/equalizer';
import type { Track } from '@em-spotify/shared/types';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import '#widget/widget.ts';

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

const trackOf = (index: number) => ({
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

const rootOf = (element: Element): ShadowRoot => {
  if (!element.shadowRoot) {
    throw new Error('the widget has no shadow root');
  }
  return element.shadowRoot;
};

const part = (element: Element, name: string): HTMLElement | undefined =>
  rootOf(element).querySelector<HTMLElement>(`[data-part="${name}"]`) ?? undefined;

const shows = (element: Element, name: string): boolean => {
  const target = part(element, name);
  return target !== undefined && getComputedStyle(target).display !== 'none';
};

const rulesOf = (element: Element): string[] =>
  rootOf(element).adoptedStyleSheets.flatMap((sheet) =>
    [...sheet.cssRules].map((rule) => rule.cssText),
  );

/**
 * Every rule that was put into a stylesheet, as the library wrote it. happy-dom drops the rules
 * that have nested blocks from `cssRules`, so `rulesOf` can miss them; the texts are recorded
 * when they are inserted.
 */
const watchRules = (): (() => string[]) => {
  const spy = vi.spyOn(CSSStyleSheet.prototype, 'insertRule');
  return () => spy.mock.calls.map(([rule]) => rule);
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

/** Asks the poller of every card for an answer at once, as a tab that is shown again does. */
const poll = async () => {
  document.dispatchEvent(new Event('visibilitychange'));
  await settle();
};

const make = async (attributes: Record<string, string> = {}) => {
  const element = document.createElement('spotify-widget');
  element.setAttribute('api', 'https://api.test');
  Object.entries(attributes).forEach(([name, value]) => {
    element.setAttribute(name, value);
  });
  document.body.append(element);
  await vi.waitFor(() => {
    expect(fetch).toHaveBeenCalled();
  });
  await settle();
  return element;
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

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('<spotify-widget>', () => {
  it('shows the playing track from the api of the attribute (AC-01)', async () => {
    const { fetchMock } = stubApi({ state: 'playing', fetchedAt: 1, track });
    const element = await make();
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('https://api.test/api/now-playing');
    expect(part(element, 'title')?.textContent).toBe('Song');
    expect(part(element, 'artist')?.textContent).toBe('A, B');
    expect(part(element, 'album')?.textContent).toBe('Album');
    expect(part(element, 'label-text')?.textContent).toBe('Now playing on');
    expect(part(element, 'card')?.dataset.state).toBe('playing');
  });

  it('shows only the idle text when nothing plays', async () => {
    stubApi({ state: 'idle', fetchedAt: 1, track: null });
    const element = await make({ lang: 'ru' });
    expect(part(element, 'card')?.dataset.state).toBe('idle');
    expect(part(element, 'label-text')?.textContent).toBe('Ничего не играет');
    expect(shows(element, 'title')).toBe(false);
    expect(shows(element, 'equalizer')).toBe(false);
    expect(shows(element, 'cover')).toBe(false);
  });

  it('marks a paused track', async () => {
    stubApi({ state: 'paused', fetchedAt: 1, track });
    const element = await make();
    expect(part(element, 'label-text')?.textContent).toBe('Paused on');
  });

  it('links to the track unless the link is off', async () => {
    stubApi({ state: 'playing', fetchedAt: 1, track });
    const linked = await make();
    expect(part(linked, 'card')?.getAttribute('href')).toBe(track.url);
    const plain = await make({ link: 'false' });
    expect(part(plain, 'card')?.getAttribute('href')).toBe('');
  });

  it('hides the parts it is told to hide', async () => {
    stubApi({ state: 'playing', fetchedAt: 1, track });
    const element = await make({ hide: 'cover,equalizer,album' });
    expect(shows(element, 'cover')).toBe(false);
    expect(shows(element, 'equalizer')).toBe(false);
    expect(shows(element, 'album')).toBe(false);
    expect(shows(element, 'title')).toBe(true);
    expect(shows(element, 'progress')).toBe(true);
  });

  it('takes the layout and the size from the attributes', async () => {
    stubApi({ state: 'playing', fetchedAt: 1, track });
    const element = await make({ layout: 'horizontal', width: '400' });
    expect(part(element, 'card')?.dataset.layout).toBe('horizontal');
    expect(element.style.width).toBe('400px');
  });

  it('follows the attributes', async () => {
    stubApi({ state: 'playing', fetchedAt: 1, track });
    const element = await make();
    element.setAttribute('lang', 'cs');
    await settle();
    expect(part(element, 'label-text')?.textContent).toBe('Právě hraje na');
  });

  it('draws the waveform, lights the played part and counts the time', async () => {
    stubApi({ state: 'playing', fetchedAt: 1, track });
    const element = await make();
    const bars = [...rootOf(element).querySelectorAll<HTMLElement>('[data-part="bar"]')];
    expect(bars).toHaveLength(40);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(part(element, 'elapsed')?.textContent).toBe('0:50');
    expect(part(element, 'total')?.textContent).toBe('3:20');
    expect(bars[0]?.style.opacity).toBe('1');
    expect(bars[39]?.style.opacity).toBe('0.28');
  });

  it('lays the text over the cover in the square layout', async () => {
    stubApi({ state: 'playing', fetchedAt: 1, track });
    const square = await make({ layout: 'square' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(part(square, 'card')?.getAttribute('data-layout')).toBe('square');
    expect(shows(square, 'scrim')).toBe(true);
    const vertical = await make();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(shows(vertical, 'scrim')).toBe(false);
  });

  it('keeps every bar lit when the wave progress is hidden', async () => {
    stubApi({ state: 'playing', fetchedAt: 1, track });
    const element = await make({ hide: 'wave-progress' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    const bars = [...rootOf(element).querySelectorAll<HTMLElement>('[data-part="bar"]')];
    expect(bars.every((bar) => bar.style.opacity === '1')).toBe(true);
    expect(shows(element, 'progress')).toBe(true);
  });

  it('keeps the wave progress when only the listening bar is hidden', async () => {
    stubApi({ state: 'playing', fetchedAt: 1, track });
    const element = await make({ hide: 'progress' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    const bars = [...rootOf(element).querySelectorAll<HTMLElement>('[data-part="bar"]')];
    expect(bars.some((bar) => bar.style.opacity !== '1')).toBe(true);
    expect(shows(element, 'progress')).toBe(false);
  });
});

describe('an equal poll', () => {
  it('writes only the progress parts when the answer is the same and progressMs moved', async () => {
    const { api } = stubApi({ state: 'playing', fetchedAt: 1, track });
    const element = await make({ layout: 'square', link: 'true' });
    expect(await writesOfEqualPoll(element, api, ['fill', 'elapsed', 'bar'])).toEqual([]);
    expect(part(element, 'title')?.textContent).toBe('Song');
  });
});

describe('the structure of the card (AC-03 to AC-07)', () => {
  it('has no shadow root and no custom element inside the shadow root of the widget (AC-03)', async () => {
    stubApi({ state: 'playing', fetchedAt: 1, track });
    const element = await make();
    const inside = [...rootOf(element).querySelectorAll('*')];
    expect(inside.length).toBeGreaterThan(50);
    expect(inside.filter((node) => node.shadowRoot !== null)).toEqual([]);
    expect(inside.filter((node) => node.localName.includes('-'))).toEqual([]);
  });

  it('leaves the stylesheets and the head of the page as they were (AC-04)', async () => {
    stubApi({ state: 'playing', fetchedAt: 1, track });
    const adopted = [...document.adoptedStyleSheets];
    const sheets = [...document.styleSheets];
    const styles = [...document.head.querySelectorAll('style')];
    const element = await make();
    expect(element.shadowRoot?.adoptedStyleSheets.length).toBeGreaterThan(0);
    expect([...document.adoptedStyleSheets]).toEqual(adopted);
    expect([...document.styleSheets]).toEqual(sheets);
    expect([...document.head.querySelectorAll('style')]).toEqual(styles);
  });

  it('puts the styles of the host on the host (AC-05)', async () => {
    stubApi({ state: 'playing', fetchedAt: 1, track });
    const element = await make({ width: '400' });
    expect(element.style.display).toBe('block');
    expect(element.style.width).toBe('400px');
    expect(element.style.maxWidth).toBe('100%');
    expect(element.style.opacity).toBe('1');
    expect(element.style.transition).toBe('opacity 180ms ease-out');
  });

  it('follows an attribute that is set, changed and removed (AC-06)', async () => {
    stubApi({ state: 'playing', fetchedAt: 1, track });
    const element = await make();
    const layout = () => part(element, 'card')?.dataset.layout;
    expect(layout()).toBe('vertical');
    element.setAttribute('layout', 'horizontal');
    expect(layout()).toBe('horizontal');
    element.setAttribute('layout', 'square');
    expect(layout()).toBe('square');
    element.removeAttribute('layout');
    expect(layout()).toBe('vertical');
    element.setAttribute('width', '500');
    expect(element.style.width).toBe('500px');
    element.removeAttribute('width');
    expect(element.style.width).toBe('320px');
  });

  it('tells an absent attribute from an empty one (AC-07)', async () => {
    stubApi({ state: 'playing', fetchedAt: 1, track });
    const blurOf = async (attributes: Record<string, string>) =>
      part(await make(attributes), 'card')?.dataset.blur;
    expect(await blurOf({})).toBe('false');
    expect(await blurOf({ 'cover-blur': '' })).toBe('true');
    expect(await blurOf({ 'cover-blur': 'false' })).toBe('false');
    const hrefOf = async (attributes: Record<string, string>) =>
      part(await make(attributes), 'card')?.getAttribute('href');
    expect(await hrefOf({})).toBe(track.url);
    expect(await hrefOf({ link: '' })).toBe(track.url);
    expect(await hrefOf({ link: 'false' })).toBe('');
  });
});

describe('the motion of the card (AC-08, AC-09)', () => {
  const animate = vi.fn();

  beforeEach(() => {
    animate.mockReset();
    Object.defineProperty(HTMLElement.prototype, 'animate', {
      configurable: true,
      writable: true,
      value: animate,
    });
  });

  afterEach(() => {
    Reflect.deleteProperty(HTMLElement.prototype, 'animate');
  });

  it('gives each of the 40 bars the timings of the track (AC-08)', async () => {
    stubApi({ state: 'playing', fetchedAt: 1, track });
    const element = await make();
    const bars = [...rootOf(element).querySelectorAll<HTMLElement>('[data-part="bar"]')];
    const timings = barTimings('t1', equalizerBars);
    expect(bars).toHaveLength(40);
    bars.forEach((bar, index) => {
      expect(bar.style.getPropertyValue('--d')).toBe(`${timings[index]?.duration}s`);
      expect(bar.style.getPropertyValue('--delay')).toBe(`${timings[index]?.delay}s`);
      expect(bar.style.getPropertyValue('--lo')).toBe(String(timings[index]?.low));
      expect(bar.style.getPropertyValue('--hi')).toBe(String(timings[index]?.high));
    });
  });

  it('moves the elapsed time, the listening bar and the lit bars with the frame loop (AC-08)', async () => {
    stubApi({ state: 'playing', fetchedAt: 1, track });
    const element = await make();
    expect(part(element, 'elapsed')?.textContent).toBe('0:50');
    const now = performance.now();
    vi.spyOn(performance, 'now').mockImplementation(() => now + 10_000);
    await new Promise((resolve) => setTimeout(resolve, 60));
    const bars = [...rootOf(element).querySelectorAll<HTMLElement>('[data-part="bar"]')];
    expect(part(element, 'elapsed')?.textContent).toBe('1:00');
    expect(parseFloat(part(element, 'fill')?.style.width ?? '')).toBeCloseTo(30, 0);
    expect(bars[11]?.style.opacity).toBe('1');
    expect(bars[11]?.style.background).toContain('--widget-progress');
    expect(bars[12]?.style.opacity).toBe('0.28');
    expect(bars[12]?.style.background).toContain('--widget-bars');
  });

  it('runs the track change when the id changes and animates the rows and the backdrop (AC-08)', async () => {
    const { api } = stubApi(playing(trackOf(1)));
    const element = await make({ 'cover-blur': '' });
    expect(animate).not.toHaveBeenCalled();
    api.body = playing(trackOf(2));
    await poll();
    const animated = animate.mock.contexts as HTMLElement[];
    ['title', 'artist', 'album', 'equalizer', 'progress', 'backdrop'].forEach((name) => {
      expect(animated).toContain(part(element, name));
    });
    animate.mockClear();
    await poll();
    expect(animate).not.toHaveBeenCalled();
  });

  it('creates no animation with reduced motion (AC-08)', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => undefined }));
    const { api } = stubApi(playing(trackOf(1)));
    await make({ 'cover-blur': '' });
    api.body = playing(trackOf(2));
    await poll();
    expect(animate).not.toHaveBeenCalled();
  });

  it('gives every styled element its class and its rule in the task of append (AC-09)', () => {
    stubApi({ state: 'playing', fetchedAt: 1, track });
    const element = document.createElement('spotify-widget');
    element.setAttribute('api', 'https://api.test');
    document.body.append(element);
    const root = rootOf(element);
    const rules = rulesOf(element);
    const unclassed = [...root.querySelectorAll('*:not([class])')].map((node) => node.localName);
    // the provider of the theme, and the logo that is injected as markup
    expect(unclassed.toSorted()).toEqual(['div', 'path', 'svg']);
    [...root.querySelectorAll('[class]')].forEach((node) => {
      const name = node.getAttribute('class') ?? '';
      const token = name.split(' ').at(0) ?? '';
      expect(token).not.toBe('');
      expect(rules.some((rule) => rule.startsWith(`.${token} `))).toBe(true);
    });
    expect(rules.length).toBeGreaterThan(10);
    expect(rules.filter((rule) => rule.includes('undefined'))).toEqual([]);
  });
});

describe('the colors from the cover (AC-10, AC-11, AC-12)', () => {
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
  const custom = (element: Element, name: string): string =>
    part(element, 'card')?.style.getPropertyValue(name) ?? '';

  beforeEach(() => {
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

  it('reads the accent of the small image, follows a second track and goes back to the theme (AC-10)', async () => {
    const { api } = stubApi(playing(trackOf(1)));
    const element = await make({ 'cover-colors': '' });
    expect(readers().map((image) => image.getAttribute('src'))).toEqual([
      'https://img/thumb-1.jpg',
    ]);
    expect(custom(element, '--_accent')).toBe('#1db954');
    await finish(0, pixels(255, 0, 0));
    const red = accentOfPixels(pixels(255, 0, 0));
    expect(custom(element, '--_accent')).toBe(red);
    expect(custom(element, '--_bars')).toBe(red);
    expect(custom(element, '--_progress')).toBe(red);

    api.body = playing(trackOf(2));
    await poll();
    await finish(1, pixels(0, 0, 255));
    expect(custom(element, '--_accent')).toBe(accentOfPixels(pixels(0, 0, 255)));

    element.removeAttribute('cover-colors');
    await settle();
    expect(custom(element, '--_accent')).toBe('#1db954');
    expect(custom(element, '--_bars')).toBe('#1db954');
  });

  it('lets an accent attribute win over the cover (AC-10)', async () => {
    stubApi(playing(trackOf(1)));
    const element = await make({ 'cover-colors': '', accent: '#ff8800' });
    await finish(0, pixels(0, 0, 255));
    expect(custom(element, '--_accent')).toBe('#ff8800');
    // the bars and the progress take the cover before the accent (resolvePalette)
    expect(custom(element, '--_bars')).toBe(accentOfPixels(pixels(0, 0, 255)));
  });

  it('writes the colors of the cover only to the custom properties of the card (AC-11)', async () => {
    stubApi(playing(trackOf(1)));
    const element = await make({ 'cover-colors': '', 'cover-blur': '' });
    await finish(0, pixels(255, 0, 0));
    expect(custom(element, '--_accent')).not.toBe('#1db954');
    expect(element.style.cssText).not.toContain('--');
    const written = [...rootOf(element).querySelectorAll<HTMLElement>('[style]')].flatMap((node) =>
      [...node.style.cssText.matchAll(/(--[\w-]+)\s*:/g)].map((found) => found[1]),
    );
    expect(new Set(written)).toEqual(
      new Set([
        '--_accent',
        '--_bars',
        '--_progress',
        '--_cover',
        '--d',
        '--delay',
        '--lo',
        '--hi',
      ]),
    );
    expect(written.filter((name) => name.startsWith('--widget-'))).toEqual([]);
    expect(part(element, 'backdrop')?.style.getPropertyValue('--_cover')).toBe(
      'url("https://img/cover-1.jpg")',
    );
  });

  it('reads the public custom property before the internal one (AC-11)', async () => {
    stubApi(playing(trackOf(1)));
    const element = await make({ 'cover-colors': '' });
    await finish(0, pixels(255, 0, 0));
    const red = accentOfPixels(pixels(255, 0, 0));
    const text = rulesOf(element).join('\n');
    expect(text).toContain('var(--widget-accent, var(--_accent))');
    expect(text).toContain('var(--widget-progress, var(--_progress))');
    expect(text).not.toMatch(/--widget-(accent|bars|progress), #/);
    // happy-dom drops the rules that have nested blocks (the dot, the bar), so the public
    // property is measured on the fill of the listening bar
    const fill = part(element, 'fill');
    expect(fill && getComputedStyle(fill).backgroundColor).toBe(red);
    element.style.setProperty('--widget-progress', '#00ff00');
    expect(fill && getComputedStyle(fill).backgroundColor).toBe('#00ff00');
  });

  it('keeps the number of rules while tracks change (AC-12)', async () => {
    const inserted = watchRules();
    const { api } = stubApi(playing(trackOf(1)));
    const element = await make({ 'cover-blur': '', 'cover-colors': '' });
    await finish(0, pixels(10, 20, 30));
    const counts: number[] = [inserted().length];
    for (let index = 2; index <= 50; index += 1) {
      api.body = playing(trackOf(index));
      await poll();
      await finish(index - 1, pixels((index * 5) % 256, (index * 11) % 256, (index * 17) % 256));
      counts.push(inserted().length);
    }
    expect(readers()).toHaveLength(50);
    expect(part(element, 'backdrop')?.style.getPropertyValue('--_cover')).toBe(
      'url("https://img/cover-50.jpg")',
    );
    expect(new Set(counts.slice(1)).size).toBe(1);
    expect(counts.at(-1)).toBe(counts[1]);
  }, 20_000);
});

describe('what the card starts (AC-13 to AC-20)', () => {
  /** Counts the timers and the frames that are alive. */
  const watchTasks = () => {
    const timers = new Set<unknown>();
    const frames = new Set<unknown>();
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
    return { timers, frames };
  };

  const microtask = () => Promise.resolve();

  beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, 'animate', {
      configurable: true,
      writable: true,
      value: vi.fn(),
    });
  });

  afterEach(() => {
    Reflect.deleteProperty(HTMLElement.prototype, 'animate');
  });

  it('stops everything when the card leaves (AC-13)', async () => {
    const tasks = watchTasks();
    const { fetchMock } = stubApi(playing(trackOf(1)));
    const element = await make();
    expect(tasks.frames.size).toBe(1);
    expect(tasks.timers.size).toBe(1);
    const calls = fetchMock.mock.calls.length;
    const remove = vi.spyOn(document, 'removeEventListener');
    element.remove();
    await microtask();
    expect(remove.mock.calls.map(([type]) => type)).toContain('visibilitychange');
    expect(tasks.frames.size).toBe(0);
    expect(tasks.timers.size).toBe(0);
    await poll();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(fetchMock).toHaveBeenCalledTimes(calls);
  });

  it('leaves no timer, frame or request after three tracks and a removal (AC-14)', async () => {
    const tasks = watchTasks();
    const { api, fetchMock } = stubApi(playing(trackOf(1)));
    const element = await make({ 'cover-blur': '', 'cover-colors': '' });
    for (const index of [2, 3, 4]) {
      api.body = playing(trackOf(index));
      await poll();
    }
    // the timer of the track change is waiting, and a request is open
    expect(tasks.timers.size).toBe(2);
    api.held = true;
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(api.inFlight).toBe(1);
    const readers = vi.spyOn(document, 'createElement');
    const calls = fetchMock.mock.calls.length;
    element.remove();
    await microtask();
    expect(tasks.frames.size).toBe(0);
    // the abort of the request in flight settles it, which clears its own timeout of 5 s
    await settle();
    expect(tasks.timers.size).toBe(0);
    expect(api.inFlight).toBe(0);
    expect(readers).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(calls);
    expect(element.shadowRoot?.childNodes.length).toBe(0);
  });

  it('starts clean when the card is put back (AC-15)', async () => {
    const tasks = watchTasks();
    const { fetchMock } = stubApi(playing(trackOf(1)));
    const element = await make();
    element.remove();
    await microtask();
    document.body.append(element);
    expect(element.style.opacity).toBe('0');
    await vi.waitFor(() => {
      expect(element.style.opacity).toBe('1');
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(tasks.frames.size).toBe(1);
    expect(tasks.timers.size).toBe(1);
    expect(part(element, 'title')?.textContent).toBe('Song');
  });

  it('keeps the nodes and asks nothing when the card is moved in one task (AC-16)', async () => {
    const { fetchMock } = stubApi(playing(trackOf(1)));
    const element = await make();
    const nodes = [...rootOf(element).querySelectorAll('*')];
    const calls = fetchMock.mock.calls.length;
    const target = document.createElement('div');
    document.body.append(target);
    target.append(element);
    await settle();
    expect([...rootOf(element).querySelectorAll('*')]).toEqual(nodes);
    expect(fetchMock).toHaveBeenCalledTimes(calls);
  });

  it('keeps two cards apart (AC-17)', async () => {
    const { fetchMock } = stubApi(playing(trackOf(1)));
    const dark = await make();
    const light = document.createElement('spotify-widget');
    light.setAttribute('api', 'https://other.test');
    light.setAttribute('theme', 'light');
    document.body.append(light);
    await vi.waitFor(() => {
      expect(light.style.opacity).toBe('1');
    });
    const urls = fetchMock.mock.calls.map(([input]) => String(input));
    expect(urls.some((url) => url.startsWith('https://api.test/'))).toBe(true);
    expect(urls.some((url) => url.startsWith('https://other.test/'))).toBe(true);
    // the track color of the theme, mixed from its text and background
    expect(rulesOf(dark).join('\n')).toContain('#414141');
    expect(rulesOf(light).join('\n')).not.toContain('#414141');
  });

  it('refuses a second evaluation of the entry and keeps the first card (AC-18)', async () => {
    stubApi(playing(trackOf(1)));
    const element = await make();
    vi.resetModules();
    await expect(import('#widget/widget.ts')).rejects.toThrow(/already defined/);
    expect(part(element, 'title')?.textContent).toBe('Song');
  });

  it('falls back to the default look and the idle card without an error (AC-19)', async () => {
    const failures: unknown[] = [];
    const onError = (event: ErrorEvent) => failures.push(event.error);
    const onRejection = (reason: unknown) => failures.push(reason);
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onError as never);
    process.on('unhandledRejection', onRejection);
    const { api } = stubApi(playing(trackOf(1)));
    const odd = await make({ theme: 'nope', width: '99999', hide: 'nothing,nowhere' });
    expect(odd.style.width).toBe('640px');
    expect(part(odd, 'title')?.textContent).toBe('Song');
    expect(shows(odd, 'title')).toBe(true);
    expect(rulesOf(odd).join('\n')).toContain('#414141');
    api.fail = true;
    const broken = document.createElement('spotify-widget');
    broken.setAttribute('api', 'https://api.test');
    document.body.append(broken);
    await vi.waitFor(
      () => {
        expect(broken.style.opacity).toBe('1');
      },
      { timeout: 4000 },
    );
    expect(part(broken, 'card')?.dataset.state).toBe('idle');
    await settle();
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onError as never);
    process.off('unhandledRejection', onRejection);
    expect(failures).toEqual([]);
  });

  it('asks the new address at the next poll after the api changes (AC-20)', async () => {
    const { fetchMock } = stubApi(playing(trackOf(1)));
    const element = await make();
    const calls = fetchMock.mock.calls.length;
    element.setAttribute('api', 'https://moved.test');
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(calls);
    await poll();
    expect(fetchMock).toHaveBeenCalledTimes(calls + 1);
    expect(String(fetchMock.mock.calls.at(-1)?.[0])).toContain(
      'https://moved.test/api/now-playing',
    );
  });
});
