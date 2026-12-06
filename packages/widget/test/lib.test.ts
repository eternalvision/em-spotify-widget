import { accentOfPixels } from '@em-spotify/shared/cover-color';
import { type CardOptions, parseOptions } from '@em-spotify/shared/options';
import { defineWidget, effect, signal } from 'ecmact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCommon, whileConnected } from '#widget/lib/common.ts';
import { accentSource, coverAccent } from '#widget/lib/cover-color.ts';
import { createNowPlaying, followCoverAccent } from '#widget/lib/now-playing.ts';
import { createPlayer } from '#widget/lib/player.ts';
import { startPolling } from '#widget/lib/poller.ts';
import { attributes, createAttrs } from '#widget/lib/props.ts';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('the player store (AC-01)', () => {
  it('replaces the snapshot with receive and tells the readers', () => {
    const player = createPlayer();
    expect(player.snapshot).toBeNull();
    const seen: Array<number | undefined> = [];
    const stop = effect(() => {
      seen.push(player.snapshot?.receivedAt);
    });
    player.receive({ receivedAt: 1, data: { state: 'idle', fetchedAt: 1, track: null } });
    player.receive({ receivedAt: 2, data: { state: 'idle', fetchedAt: 2, track: null } });
    stop();
    expect(seen).toEqual([undefined, 1, 2]);
    expect(player.snapshot?.receivedAt).toBe(2);
  });
});

describe('startPolling (AC-02, AC-03)', () => {
  let hidden = false;
  const fetchMock = vi.fn<(input: unknown, init?: RequestInit) => Promise<Response>>();

  const answer = () => Promise.resolve(new Response(JSON.stringify({ ok: true })));

  const start = (onError = vi.fn()) => {
    const onData = vi.fn();
    const stop = startPolling({
      endpoint: () => 'https://api.test/x',
      interval: () => 3,
      parse: (value) => (typeof value === 'object' && value !== null ? value : null),
      onData,
      onError,
    });
    return { stop, onData, onError };
  };

  beforeEach(() => {
    hidden = false;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(document, 'hidden');
  });

  it('asks at once and then every interval', async () => {
    fetchMock.mockImplementation(answer);
    const { stop, onData } = start();
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onData).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2999);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    stop();
  });

  it('does not ask while the tab is hidden and asks at once when it is shown', async () => {
    fetchMock.mockImplementation(answer);
    hidden = true;
    const { stop } = start();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(fetchMock).not.toHaveBeenCalled();
    hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    stop();
  });

  it('never has two requests in flight', async () => {
    fetchMock.mockImplementation(() => new Promise<Response>(() => undefined));
    const { stop } = start();
    await vi.advanceTimersByTimeAsync(0);
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    stop();
  });

  it('gives a request 5 s and one retry, then reports the error', async () => {
    fetchMock.mockImplementation(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('aborted', 'AbortError'));
          });
        }),
    );
    const { stop, onError } = start();
    await vi.advanceTimersByTimeAsync(4999);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await vi.advanceTimersByTimeAsync(300);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(onError).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(onError).toHaveBeenCalledTimes(1);
    stop();
  });

  it('clears the timer, aborts the request and removes the listener when stopped', async () => {
    fetchMock.mockImplementation(answer);
    const added = vi.spyOn(document, 'addEventListener');
    const removed = vi.spyOn(document, 'removeEventListener');
    const first = start();
    await vi.advanceTimersByTimeAsync(0);
    expect(vi.getTimerCount()).toBe(1);
    first.stop();
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const listener = added.mock.calls.find(([type]) => type === 'visibilitychange')?.[1];
    expect(listener).toBeTypeOf('function');
    expect(removed).toHaveBeenCalledWith('visibilitychange', listener);
    added.mockRestore();

    fetchMock.mockReset();
    fetchMock.mockImplementation(() => new Promise<Response>(() => undefined));
    const second = start();
    await vi.advanceTimersByTimeAsync(0);
    const signal = fetchMock.mock.calls[0]?.[1]?.signal;
    expect(signal?.aborted).toBe(false);
    second.stop();
    expect(signal?.aborted).toBe(true);
    removed.mockRestore();
  });
});

describe('cover accent (AC-04 to AC-07)', () => {
  const pixels = (red: number, green: number, blue: number): Uint8ClampedArray => {
    const data = new Uint8ClampedArray(16 * 16 * 4);
    for (let index = 0; index < data.length; index += 4) {
      data.set([red, green, blue, 255], index);
    }
    return data;
  };
  const spyOnCreate = () => vi.spyOn(document, 'createElement');
  let createSpy: ReturnType<typeof spyOnCreate>;
  let next = pixels(255, 0, 0);
  let context: 'ok' | 'none' | 'throws' = 'ok';

  // the images the code under test created, in order
  const images = (): HTMLImageElement[] =>
    createSpy.mock.results.flatMap(({ value }) =>
      value instanceof HTMLImageElement ? [value] : [],
    );
  const sources = (): Array<string | null> => images().map((image) => image.getAttribute('src'));

  beforeEach(() => {
    next = pixels(255, 0, 0);
    context = 'ok';
    createSpy = spyOnCreate();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function () {
      if (context === 'none') {
        return null;
      }
      return {
        drawImage: () => undefined,
        getImageData: () => {
          if (context === 'throws') {
            throw new DOMException('tainted', 'SecurityError');
          }
          return { data: next };
        },
      } as unknown as CanvasRenderingContext2D;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const finish = (index: number, type: 'load' | 'error'): void => {
    images()[index]?.dispatchEvent(new Event(type));
  };

  it('settles with the accent of the pixels when the image loads', async () => {
    const result = coverAccent('https://img/a.jpg');
    expect(sources()).toEqual(['https://img/a.jpg']);
    expect(images()[0]?.getAttribute('crossorigin')).toBe('anonymous');
    finish(0, 'load');
    await expect(result).resolves.toBe(accentOfPixels(pixels(255, 0, 0)));
  });

  it('sets crossorigin before src, or the request is not made in CORS mode', async () => {
    const attributeSpy = vi.spyOn(Element.prototype, 'setAttribute');
    const result = coverAccent('https://img/a.jpg');
    const order = attributeSpy.mock.calls.flatMap(([name], index) =>
      attributeSpy.mock.contexts[index] instanceof HTMLImageElement ? [name] : [],
    );
    expect(order).toEqual(['crossorigin', 'src']);
    finish(0, 'error');
    await result;
  });

  it('settles with null when the image fails to load', async () => {
    const result = coverAccent('https://img/a.jpg');
    finish(0, 'error');
    await expect(result).resolves.toBeNull();
  });

  it('settles with null when the canvas has no 2d context', async () => {
    context = 'none';
    const result = coverAccent('https://img/a.jpg');
    finish(0, 'load');
    await expect(result).resolves.toBeNull();
  });

  it('settles with null when reading the pixels throws', async () => {
    context = 'throws';
    const result = coverAccent('https://img/a.jpg');
    finish(0, 'load');
    await expect(result).resolves.toBeNull();
  });

  it('takes the small image first, then the cover, then nothing', () => {
    expect(accentSource({ thumbUrl: 'thumb', coverUrl: 'cover' })).toBe('thumb');
    expect(accentSource({ thumbUrl: null, coverUrl: 'cover' })).toBe('cover');
    expect(accentSource({ thumbUrl: null, coverUrl: null })).toBeNull();
    expect(accentSource({ thumbUrl: '', coverUrl: '' })).toBeNull();
    expect(accentSource(null)).toBeNull();
  });

  describe('followCoverAccent', () => {
    const optionsOf = (colors: boolean) => {
      const options = signal<CardOptions>(
        parseOptions((name) => (name === 'cover-colors' && colors ? '' : null)),
      );
      return options;
    };
    const track = (id: string, thumbUrl: string | null, coverUrl: string | null = null) => ({
      id,
      title: id,
      artists: [],
      album: '',
      coverUrl,
      thumbUrl,
      url: `https://open.spotify.com/track/${id}`,
      durationMs: 1,
      progressMs: 0,
    });

    const mountFollower = (
      options: ReturnType<typeof optionsOf>,
      current: ReturnType<typeof signal<ReturnType<typeof track> | null>>,
      accent: ReturnType<typeof signal<string | null>>,
      tag: string,
    ): HTMLElement => {
      defineWidget(tag, () => {
        followCoverAccent(accent, options, current);
        return '';
      });
      const element = document.createElement(tag);
      document.body.append(element);
      return element;
    };

    afterEach(() => {
      document.body.replaceChildren();
    });

    it('sets the accent, follows the track and goes back to null', async () => {
      const options = optionsOf(true);
      const current = signal<ReturnType<typeof track> | null>(track('a', 'https://img/a-thumb'));
      const accent = signal<string | null>(null);
      mountFollower(options, current, accent, 'x-follow-a');
      expect(sources()).toEqual(['https://img/a-thumb']);
      finish(0, 'load');
      await flush();
      expect(accent.value).toBe(accentOfPixels(pixels(255, 0, 0)));

      next = pixels(0, 0, 255);
      current.value = track('b', null, 'https://img/b-cover');
      await flush();
      expect(sources()).toEqual(['https://img/a-thumb', 'https://img/b-cover']);
      finish(1, 'load');
      await flush();
      expect(accent.value).toBe(accentOfPixels(pixels(0, 0, 255)));

      current.value = null;
      await flush();
      expect(accent.value).toBeNull();
    });

    it('does not read the cover again for the same address', async () => {
      const options = optionsOf(true);
      const current = signal<ReturnType<typeof track> | null>(track('a', 'https://img/a-thumb'));
      const accent = signal<string | null>(null);
      mountFollower(options, current, accent, 'x-follow-same');
      finish(0, 'load');
      await flush();
      current.value = track('a', 'https://img/a-thumb');
      await flush();
      expect(sources()).toHaveLength(1);
    });

    it('does nothing while cover-colors is off', async () => {
      const current = signal<ReturnType<typeof track> | null>(track('a', 'https://img/a-thumb'));
      const accent = signal<string | null>('#123456');
      mountFollower(optionsOf(false), current, accent, 'x-follow-off');
      await flush();
      expect(sources()).toHaveLength(0);
      expect(accent.value).toBeNull();
    });

    it('ignores an accent that arrives after the track changed', async () => {
      const options = optionsOf(true);
      const current = signal<ReturnType<typeof track> | null>(track('a', 'https://img/a-thumb'));
      const accent = signal<string | null>(null);
      mountFollower(options, current, accent, 'x-follow-late');
      current.value = track('b', 'https://img/b-thumb');
      await flush();
      next = pixels(0, 255, 0);
      finish(1, 'load');
      await flush();
      const green = accentOfPixels(pixels(0, 255, 0));
      expect(accent.value).toBe(green);
      next = pixels(255, 0, 0);
      finish(0, 'load');
      await flush();
      expect(accent.value).toBe(green);
    });

    it('ignores an accent that arrives after the widget left', async () => {
      const options = optionsOf(true);
      const current = signal<ReturnType<typeof track> | null>(track('a', 'https://img/a-thumb'));
      const accent = signal<string | null>(null);
      const element = mountFollower(options, current, accent, 'x-follow-gone');
      element.remove();
      await flush();
      finish(0, 'load');
      await flush();
      expect(accent.value).toBeNull();
    });
  });
});

describe('createNowPlaying', () => {
  it('starts its poller once, does not restart it and stops it with the widget', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response(JSON.stringify({ state: 'idle', fetchedAt: 1 })))),
    );
    const added = vi.spyOn(document, 'addEventListener');
    const removed = vi.spyOn(document, 'removeEventListener');
    defineWidget(
      'x-now-playing-lib',
      ({ host, props }) => {
        const attrs = createAttrs(host, props);
        const common = createCommon(host, attrs);
        createNowPlaying(attrs, common.options, common.ready);
        return '';
      },
      { attributes },
    );
    const element = document.createElement('x-now-playing-lib');
    element.setAttribute('api', 'https://api.test');
    document.body.append(element);
    await flush();
    element.setAttribute('api', 'https://other.test');
    element.setAttribute('refresh', '9');
    await flush();
    const listeners = added.mock.calls.filter(([type]) => type === 'visibilitychange');
    expect(listeners).toHaveLength(1);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(element.style.opacity).toBe('1');
    element.remove();
    await flush();
    expect(removed).toHaveBeenCalledWith('visibilitychange', listeners[0]?.[1]);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
});

describe('whileConnected (AC-08)', () => {
  it('stops what it started when the widget leaves, and does not restart on a signal it reads', async () => {
    const trigger = signal(0);
    const log = { started: 0, stopped: 0 };
    defineWidget('x-while-connected', () => {
      whileConnected(() => {
        log.started += 1;
        Reflect.get(trigger, 'value');
        return () => {
          log.stopped += 1;
        };
      });
      return '';
    });
    const element = document.createElement('x-while-connected');
    document.body.append(element);
    expect(log).toEqual({ started: 1, stopped: 0 });
    trigger.value = 1;
    await flush();
    expect(log).toEqual({ started: 1, stopped: 0 });
    element.remove();
    await flush();
    expect(log).toEqual({ started: 1, stopped: 1 });
    trigger.value = 2;
    await flush();
    expect(log).toEqual({ started: 1, stopped: 1 });
  });

  it('accepts a start that returns nothing', async () => {
    defineWidget('x-while-void', () => {
      whileConnected(() => undefined);
      return '';
    });
    const element = document.createElement('x-while-void');
    document.body.append(element);
    expect(() => {
      element.remove();
    }).not.toThrow();
    // an error while the widget is disposed would surface as an unhandled error here
    await flush();
  });
});
