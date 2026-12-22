import { listTexts } from '@em-spotify/shared/texts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '#widget/widget.ts';

const profile = {
  fetchedAt: 1,
  id: 'u',
  name: 'Demo Listener',
  url: 'https://open.spotify.com/user/u',
  imageUrl: 'https://img/me.jpg',
};

interface Api {
  body: unknown;
  status: number;
}

const stubApi = (body: unknown, status = 200) => {
  const api: Api = { body, status };
  const fetchMock = vi.fn((_input: unknown, _init?: unknown) =>
    Promise.resolve(
      api.status === 200
        ? new Response(JSON.stringify(api.body))
        : new Response('', { status: api.status }),
    ),
  );
  vi.stubGlobal('fetch', fetchMock);
  return { api, fetchMock };
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

const make = async (attributes: Record<string, string> = {}) => {
  const element = document.createElement('spotify-profile');
  element.setAttribute('api', 'https://api.test');
  Object.entries(attributes).forEach(([name, value]) => {
    element.setAttribute(name, value);
  });
  document.body.append(element);
  await vi.waitFor(() => {
    expect(fetch).toHaveBeenCalled();
  });
  await vi.waitFor(
    () => {
      expect(element.style.opacity).toBe('1');
    },
    { timeout: 4000 },
  );
  await settle();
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

const shows = (element: Element, name: string): boolean => {
  const target = part(element, name);
  return target !== undefined && getComputedStyle(target).display !== 'none';
};

/** The rule of the class of the element, as the library inserted it (happy-dom drops some). */
const watchRules = () => {
  const spy = vi.spyOn(CSSStyleSheet.prototype, 'insertRule');
  return (node: Element | undefined): string => {
    const name = node?.getAttribute('class')?.split(' ').at(0) ?? '';
    return spy.mock.calls.map(([rule]) => rule).find((rule) => rule.startsWith(`.${name} `)) ?? '';
  };
};

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('<spotify-profile>', () => {
  it('shows the name, the picture and the link, with no subtitle (AC-01)', async () => {
    stubApi(profile);
    const element = await make();
    expect(part(element, 'title')?.textContent).toBe('Demo Listener');
    expect(part(element, 'subtitle')).toBeUndefined();
    expect(part(element, 'row')?.getAttribute('href')).toBe(profile.url);
    expect(part(element, 'cover')?.querySelector('img')?.getAttribute('src')).toBe(
      profile.imageUrl,
    );
  });

  it('has no shadow root and no custom element inside its shadow root (AC-01)', async () => {
    stubApi(profile);
    const element = await make();
    const inside = [...rootOf(element).querySelectorAll('*')];
    expect(inside.length).toBeGreaterThan(8);
    expect(inside.filter((node) => node.shadowRoot !== null)).toEqual([]);
    expect(inside.filter((node) => node.localName.includes('-'))).toEqual([]);
  });

  it('follows the options hide and link (AC-02)', async () => {
    const ruleOf = watchRules();
    stubApi(profile);
    const element = await make();
    expect(shows(element, 'cover')).toBe(true);
    expect(ruleOf(part(element, 'logo'))).not.toContain('display: none');
    element.setAttribute('hide', 'cover,logo');
    element.setAttribute('link', 'false');
    await settle();
    expect(shows(element, 'cover')).toBe(false);
    expect(ruleOf(part(element, 'logo'))).toContain('display: none');
    expect(part(element, 'row')?.getAttribute('href')).toBe('');
    element.removeAttribute('hide');
    element.removeAttribute('link');
    await settle();
    expect(part(element, 'row')?.getAttribute('href')).toBe(profile.url);
  });

  it('shows the unavailable text on an error, with no picture and no link (AC-03)', async () => {
    stubApi('', 502);
    const element = await make();
    expect(part(element, 'message')?.textContent).toBe('Spotify is not available');
    expect(part(element, 'title')?.textContent).toBe('');
    expect(part(element, 'row')?.getAttribute('href')).toBe('');
    const image = part(element, 'cover')?.querySelector('img');
    expect(image?.getAttribute('src') ?? '').toBe('');
  });

  it('keeps the name while hide names the artist (AC-02)', async () => {
    stubApi(profile);
    const element = await make({ hide: 'artist' });
    expect(shows(element, 'title')).toBe(true);
    expect(part(element, 'title')?.textContent).toBe('Demo Listener');
  });

  it('shows the unavailable text in the language of lang (AC-02)', async () => {
    stubApi('', 502);
    const element = await make();
    element.setAttribute('lang', 'cs');
    await settle();
    expect(part(element, 'message')?.textContent).toBe(listTexts.cs.unavailable);
  });

  it('recovers when a later answer is good (AC-03)', async () => {
    const { api } = stubApi('', 502);
    const element = await make();
    expect(part(element, 'message')?.textContent).toBe('Spotify is not available');
    api.status = 200;
    api.body = profile;
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(part(element, 'message')?.textContent).toBe('');
    expect(part(element, 'title')?.textContent).toBe('Demo Listener');
  });

  it('asks nothing after it leaves, and starts one poller when it returns (AC-03)', async () => {
    const { fetchMock } = stubApi(profile);
    const element = await make();
    const calls = fetchMock.mock.calls.length;
    element.remove();
    await Promise.resolve();
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(fetchMock).toHaveBeenCalledTimes(calls);
    document.body.append(element);
    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(calls + 1);
    });
    await settle();
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(calls + 2);
  });

  it('prevents the click on the row while the link is off (AC-02)', async () => {
    stubApi(profile);
    const element = await make({ link: 'false' });
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    part(element, 'row')?.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
  });
});
