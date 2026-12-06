import { attributeNames } from '@em-spotify/shared/options';
import { widgetTags } from '@em-spotify/shared/widgets';
import { computed, defineWidget, effect } from 'ecmact';
import { afterEach, describe, expect, it } from 'vitest';
import '#widget/widget.ts';
import { createCommon } from '#widget/lib/common.ts';
import { attributes, createAttrs, endpointOf } from '#widget/lib/props.ts';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const reads: Array<string | null> = [];
const derived: Array<string | null> = [];
const peeks: Array<string | null> = [];
const empties: Array<string | null> = [];

defineWidget(
  'x-props-probe',
  ({ host, props }) => {
    const attrs = createAttrs(host, props);
    const blur = computed(() => attrs.read('cover-blur'));
    effect(() => {
      reads.push(attrs.read('cover-blur'));
    });
    effect(() => {
      derived.push(blur.value);
    });
    effect(() => {
      peeks.push(attrs.peek('cover-blur'));
    });
    effect(() => {
      empties.push(attrs.read('api'));
    });
    return 'probe';
  },
  { attributes },
);

defineWidget(
  'x-common-probe',
  ({ host, props }) => {
    const common = createCommon(host, createAttrs(host, props));
    host.addEventListener('probe-ready', () => {
      common.ready.value = true;
    });
    return 'common';
  },
  { attributes },
);

let probed: ReturnType<typeof createCommon> | undefined;

defineWidget(
  'x-theme-probe',
  ({ host, props }) => {
    probed = createCommon(host, createAttrs(host, props));
    return 'theme';
  },
  { attributes },
);

const mount = (tag: string, attrs: Record<string, string> = {}): HTMLElement => {
  const element = document.createElement(tag);
  Object.entries(attrs).forEach(([name, value]) => {
    element.setAttribute(name, value);
  });
  document.body.append(element);
  return element;
};

afterEach(() => {
  document.body.replaceChildren();
  [reads, derived, peeks, empties].forEach((log) => {
    log.length = 0;
  });
});

describe('the entry (E01)', () => {
  it('defines all nine elements', () => {
    Object.values(widgetTags).forEach((tag) => {
      expect(customElements.get(tag), tag).toBeDefined();
    });
    expect(Object.values(widgetTags)).toHaveLength(9);
  });

  it('observes exactly the attributes of the contract plus api', () => {
    const expected = [...attributeNames, 'api'].sort();
    expect(expected).toHaveLength(22);
    Object.values(widgetTags).forEach((tag) => {
      const observed = (customElements.get(tag) as unknown as { observedAttributes: string[] })
        .observedAttributes;
      expect([...observed].sort(), tag).toEqual(expected);
    });
  });
});

describe('the attribute adapter (E02, E03, E04)', () => {
  it('tells an absent attribute from an empty one', async () => {
    mount('x-props-probe');
    mount('x-props-probe', { 'cover-blur': '' });
    mount('x-props-probe', { 'cover-blur': 'true' });
    await flush();
    expect(reads).toEqual([null, '', 'true']);
  });

  it('runs a computed again after set, change and remove', async () => {
    const element = mount('x-props-probe');
    await flush();
    element.setAttribute('cover-blur', '');
    await flush();
    element.setAttribute('cover-blur', 'on');
    await flush();
    element.removeAttribute('cover-blur');
    await flush();
    expect(reads).toEqual([null, '', 'on', null]);
    expect(derived).toEqual([null, '', 'on', null]);
  });

  it('keeps api="" as an empty string and builds the endpoint from it as before', async () => {
    mount('x-props-probe', { api: '' });
    await flush();
    expect(empties).toEqual(['']);
    expect(endpointOf('', '/api/now-playing')).toBe('/api/now-playing');
    expect(endpointOf(null, '/api/now-playing', { limit: '3' })).toBe(
      `${location.origin}/api/now-playing?limit=3`,
    );
  });

  it('does not make the caller follow the attribute when it peeks', async () => {
    const element = mount('x-props-probe');
    await flush();
    element.setAttribute('cover-blur', 'x');
    await flush();
    expect(reads).toEqual([null, 'x']);
    expect(peeks).toEqual([null]);
  });
});

describe('the theme (D22)', () => {
  it('stays the same object while the cover accent changes, and the palette follows it', async () => {
    mount('x-theme-probe', { 'cover-colors': '' });
    await flush();
    const common = probed;
    expect(common).toBeDefined();
    const theme = common?.theme.value;
    const plain = common?.palette.value.accent;
    if (common) {
      common.accent.value = '#ff0000';
    }
    await flush();
    expect(common?.theme.value).toBe(theme);
    expect(common?.palette.value.accent).toBe('#ff0000');
    expect(common?.palette.value.accent).not.toBe(plain);
    expect(theme?.accent).toBe(plain);
  });
});

describe('the host styles (S06)', () => {
  it('keeps the five host styles inline on the host', async () => {
    const page = document.createElement('style');
    page.textContent = 'x-common-probe { width: 50px; display: inline; }';
    document.head.append(page);
    const element = mount('x-common-probe', { width: '300' });
    await flush();
    expect(element.style.display).toBe('block');
    expect(element.style.width).toBe('300px');
    expect(getComputedStyle(element).width).toBe('300px');
    expect(getComputedStyle(element).display).toBe('block');
    expect(element.style.maxWidth).toBe('100%');
    expect(element.style.opacity).toBe('0');
    expect(element.style.transition).toBe('opacity 180ms ease-out');
    element.dispatchEvent(new Event('probe-ready'));
    await flush();
    expect(element.style.opacity).toBe('1');
    page.remove();
  });

  it('follows the width attribute', async () => {
    const element = mount('x-common-probe', { width: '300' });
    await flush();
    element.setAttribute('width', '420');
    await flush();
    expect(element.style.width).toBe('420px');
  });
});
