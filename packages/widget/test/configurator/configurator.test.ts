import { defaultOptions } from '@em-spotify/shared/options';
import { tags } from 'ecmact';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import '#widget/widget.ts';
import { mountConfigurator } from '#widget/configurator/configurator.ts';
import { resetValues } from '#widget/configurator/state.ts';

const all = (selector: string, root: ParentNode = document): HTMLElement[] => [
  ...root.querySelectorAll<HTMLElement>(selector),
];

const find = (selector: string, root: ParentNode = document): HTMLElement => {
  const found = root.querySelector<HTMLElement>(selector);
  if (!found) {
    throw new Error(`nothing matches ${selector}`);
  }
  return found;
};

const snippet = (): string => find('[data-part="snippet"]').textContent;

const key = (element: HTMLElement, name: string): void => {
  element.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, composed: true }));
};

const typeInto = (element: HTMLElement, text: string): void => {
  element.textContent = text;
  element.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
};

const pointerdown = (target: Element): void => {
  target.dispatchEvent(new Event('pointerdown', { bubbles: true, composed: true }));
};

const accentPreset = (): HTMLElement =>
  find('[aria-label="#ff5c5c"]', find('[role="group"][aria-label="Accent presets"]'));

const pickTab = (label: string): void => {
  all('[role="tab"]')
    .find((tab) => tab.textContent === label)
    ?.click();
};

const pickOption = (label: string, text: string): void => {
  find(`[role="combobox"][aria-label="${label}"]`).click();
  all('[role="option"]')
    .find((item) => item.textContent === text)
    ?.click();
};

const isOpen = (trigger: HTMLElement): boolean => trigger.getAttribute('aria-expanded') === 'true';

const preview = (tag = 'spotify-widget'): HTMLElement => find(tag);

/**
 * The `pointerdown` listeners that are on `document` right now, kept the way the DOM keeps them
 * (one entry per listener and capture flag), so that a removal with another flag does not count.
 */
const watchDocumentListeners = () => {
  const live: Array<{ listener: unknown; capture: boolean }> = [];
  const captureOf = (options?: boolean | AddEventListenerOptions): boolean =>
    typeof options === 'boolean' ? options : (options?.capture ?? false);
  const add = document.addEventListener.bind(document);
  const remove = document.removeEventListener.bind(document);
  vi.spyOn(document, 'addEventListener').mockImplementation(
    (
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | AddEventListenerOptions,
    ) => {
      if (type === 'pointerdown') {
        const capture = captureOf(options);
        if (!live.some((entry) => entry.listener === listener && entry.capture === capture)) {
          live.push({ listener, capture });
        }
      }
      add(type, listener, options);
    },
  );
  vi.spyOn(document, 'removeEventListener').mockImplementation(
    (
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | AddEventListenerOptions,
    ) => {
      if (type === 'pointerdown') {
        const capture = captureOf(options);
        const index = live.findIndex(
          (entry) => entry.listener === listener && entry.capture === capture,
        );
        if (index >= 0) {
          live.splice(index, 1);
        }
      }
      remove(type, listener, options);
    },
  );
  return () => live.length;
};

let restoreLoading: () => void;
let listeners: () => number;
let warn: MockInstance<typeof console.warn>;
let rules: MockInstance<CSSStyleSheet['insertRule']>;

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      Promise.resolve(new Response(JSON.stringify({ state: 'idle', fetchedAt: 1, track: null }))),
    ),
  );
  // happy-dom cannot load a page into an iframe and prints an error for it (T05). The preview
  // iframe keeps its `src` in `data-src`, so no address is loaded and the test can still read it;
  // loading is switched on so that the blank page of an iframe without `src` is not an error
  const settings = Reflect.get(window, 'happyDOM') as {
    settings: { enableIframePageLoading: boolean };
  };
  const loading = settings.settings.enableIframePageLoading;
  settings.settings.enableIframePageLoading = true;
  restoreLoading = () => {
    settings.settings.enableIframePageLoading = loading;
  };
  vi.spyOn(HTMLIFrameElement.prototype, 'setAttribute').mockImplementation(function (
    this: HTMLIFrameElement,
    name: string,
    value: string,
  ) {
    Element.prototype.setAttribute.call(this, name === 'src' ? 'data-src' : name, value);
  });
  warn = vi.spyOn(console, 'warn');
  listeners = watchDocumentListeners();
  rules = vi.spyOn(CSSStyleSheet.prototype, 'insertRule');
  resetValues();
  document.body.append(tags.div({ id: 'app' }));
  mountConfigurator('#app');
});

afterEach(() => {
  // T05: the run prints no warning of the library
  expect(warn.mock.calls.map(([message]) => String(message)).join('\n')).not.toContain('ecmact:');
  // closes whatever a test left open, so that no listener of a control outlives the page
  pointerdown(document.body);
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  restoreLoading();
});

describe('configurator', () => {
  it('starts with a snippet that has no options', () => {
    expect(snippet()).toContain('<spotify-widget></spotify-widget>');
  });

  it('uses no native form controls at all, in the page and in the preview widget (C02)', () => {
    const native = 'input, select, textarea, button, option';
    const root = preview().shadowRoot;
    expect(root).not.toBeNull();
    expect(all('[data-part]', root ?? document).length).toBeGreaterThan(3);
    expect(all(native)).toHaveLength(0);
    expect(all(native, root ?? document)).toHaveLength(0);
  });

  it('picks an option from the custom select with the mouse', () => {
    find('[role="combobox"][aria-label="Theme"]').click();
    const light = all('[role="option"]').find((item) => item.textContent === 'light');
    light?.click();
    expect(snippet()).toContain('theme="light"');
  });

  it('picks an option from the custom select with the keyboard', () => {
    const trigger = find('[role="combobox"][aria-label="Layout"]');
    key(trigger, 'ArrowDown');
    key(trigger, 'ArrowDown');
    key(trigger, 'Enter');
    expect(snippet()).toContain('layout="horizontal"');
  });

  it('hides and shows a part with its chip', () => {
    const chip = all('[role="checkbox"]').find((item) => item.textContent === 'cover');
    chip?.click();
    expect(snippet()).toContain('hide="cover"');
    chip?.click();
    expect(snippet()).toContain('<spotify-widget></spotify-widget>');
  });

  it('turns a switch off and back to its default', () => {
    const toggle = find('[role="switch"][aria-checked="true"]');
    toggle.click();
    expect(snippet()).toContain('link="false"');
    toggle.click();
    expect(snippet()).not.toContain('link=');
  });

  it('moves a slider with the keyboard', () => {
    const slider = find('[role="slider"][aria-label="Corner radius"]');
    key(slider, 'ArrowRight');
    expect(snippet()).toContain('radius="19"');
    key(slider, 'End');
    expect(snippet()).toContain('radius="48"');
  });

  it('takes a color typed into the custom text field', () => {
    typeInto(find('[role="textbox"][aria-label="Accent"]'), '#FF0000');
    expect(snippet()).toContain('accent="FF0000"');
  });

  it('takes a color from the palette', () => {
    find('[role="button"][aria-label="Accent palette"]').click();
    accentPreset().click();
    expect(snippet()).toContain('accent="ff5c5c"');
  });

  it('writes the snippet of the selected tab', () => {
    pickTab('Iframe');
    expect(snippet()).toMatch(/^<iframe /);
    pickTab('Image');
    expect(snippet()).toMatch(/^<img /);
  });

  it('switches to another widget with its own tag, address and options', () => {
    pickOption('Widget', 'Top tracks');
    expect(snippet()).toContain('<spotify-top-tracks></spotify-top-tracks>');
    pickTab('Iframe');
    expect(snippet()).toContain('/embed?widget=top-tracks');
    pickTab('Image');
    expect(snippet()).toContain('/card.svg?widget=top-tracks');
  });

  it('leaves out options the widget does not understand', () => {
    const slider = find('[role="slider"][aria-label="Corner radius"]');
    key(slider, 'ArrowRight');
    pickOption('Widget', 'Profile card');
    expect(snippet()).not.toContain('count=');
    expect(snippet()).toContain('radius="19"');
  });

  it('shows the widget in the preview', () => {
    expect(all('spotify-widget')).toHaveLength(1);
  });

  it('shows exactly one preview widget that follows every option and is replaced by the next widget (C03)', () => {
    const first = preview();
    expect(first.hasAttribute('theme')).toBe(false);
    pickOption('Theme', 'light');
    expect(preview()).toBe(first);
    expect(first.getAttribute('theme')).toBe('light');
    key(find('[role="slider"][aria-label="Corner radius"]'), 'ArrowRight');
    expect(first.getAttribute('radius')).toBe('19');
    pickOption('Theme', defaultOptions.theme);
    expect(first.hasAttribute('theme')).toBe(false);

    pickOption('Widget', 'Top tracks');
    expect(all('spotify-widget')).toHaveLength(0);
    expect(all('spotify-top-tracks')).toHaveLength(1);
    expect(first.isConnected).toBe(false);
    expect(preview('spotify-top-tracks').shadowRoot).not.toBeNull();
  });

  it('keeps the iframe and the image previews on the same options', () => {
    pickOption('Theme', 'light');
    expect(find('iframe').getAttribute('data-src')).toContain('theme=light');
    expect(find('img').getAttribute('src')).toContain('/card.svg?theme=light');
  });
});

describe('controls', () => {
  it('opens the select with Enter and Space, moves with the arrows and Home and End (C02)', () => {
    const trigger = find('[role="combobox"][aria-label="Theme"]');
    expect(trigger.getAttribute('aria-haspopup')).toBe('listbox');
    key(trigger, ' ');
    expect(isOpen(trigger)).toBe(true);
    key(trigger, 'End');
    key(trigger, 'Enter');
    expect(isOpen(trigger)).toBe(false);
    expect(snippet()).toContain('theme="');
    key(trigger, 'Enter');
    expect(isOpen(trigger)).toBe(true);
    key(trigger, 'Home');
    key(trigger, ' ');
    expect(isOpen(trigger)).toBe(false);
    expect(
      all('[role="option"]', trigger.parentElement ?? document).map((item) =>
        item.getAttribute('aria-selected'),
      ),
    ).toContain('true');
  });

  it('closes the select and the palette with Escape (C02)', () => {
    const trigger = find('[role="combobox"][aria-label="Theme"]');
    key(trigger, 'ArrowDown');
    expect(isOpen(trigger)).toBe(true);
    key(trigger, 'Escape');
    expect(isOpen(trigger)).toBe(false);

    const swatch = find('[role="button"][aria-label="Accent palette"]');
    key(swatch, 'Enter');
    expect(swatch.getAttribute('aria-expanded')).toBe('true');
    key(swatch, 'Escape');
    expect(swatch.getAttribute('aria-expanded')).toBe('false');
  });

  it('moves between the tabs with the arrows (C02)', () => {
    const [first, second] = all('[role="tab"]');
    expect(first.getAttribute('aria-selected')).toBe('true');
    key(first, 'ArrowRight');
    expect(second.getAttribute('aria-selected')).toBe('true');
    expect(second.getAttribute('tabindex')).toBe('0');
    expect(first.getAttribute('tabindex')).toBe('-1');
  });

  it('closes an open select or palette on a pointerdown outside, not on one inside (AC-05)', () => {
    const trigger = find('[role="combobox"][aria-label="Theme"]');
    trigger.click();
    expect(isOpen(trigger)).toBe(true);
    pointerdown(find('[role="listbox"]', trigger.parentElement ?? document));
    pointerdown(trigger);
    expect(isOpen(trigger)).toBe(true);
    pointerdown(find('h1'));
    expect(isOpen(trigger)).toBe(false);

    const swatch = find('[role="button"][aria-label="Accent palette"]');
    swatch.click();
    expect(swatch.getAttribute('aria-expanded')).toBe('true');
    pointerdown(accentPreset());
    pointerdown(find('[role="textbox"][aria-label="Accent"]'));
    expect(swatch.getAttribute('aria-expanded')).toBe('true');
    pointerdown(find('h1'));
    expect(swatch.getAttribute('aria-expanded')).toBe('false');
  });

  it('holds a document listener only while a control is open (C06, AC-06)', () => {
    const trigger = find('[role="combobox"][aria-label="Theme"]');
    const swatch = find('[role="button"][aria-label="Accent palette"]');
    expect(listeners()).toBe(0);
    trigger.click();
    expect(listeners()).toBe(1);
    trigger.click();
    expect(listeners()).toBe(0);
    for (let round = 0; round < 20; round += 1) {
      trigger.click();
      trigger.click();
      swatch.click();
      swatch.click();
    }
    expect(listeners()).toBe(0);
    trigger.click();
    key(trigger, 'Escape');
    expect(listeners()).toBe(0);
    swatch.click();
    key(swatch, 'Escape');
    expect(listeners()).toBe(0);
    trigger.click();
    swatch.click();
    expect(listeners()).toBe(2);
    pointerdown(find('h1'));
    expect(listeners()).toBe(0);
  });

  it('does not rewrite the text of the field while the user types, and shows a value from outside (AC-07)', () => {
    const editor = find('[role="textbox"][aria-label="Font family"]');
    editor.textContent = 'Georgia';
    const typed = editor.firstChild;
    editor.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    expect(snippet()).toContain('font="Georgia"');
    expect(editor.firstChild).toBe(typed);

    const accent = find('[role="textbox"][aria-label="Accent"]');
    expect(accent.textContent).toBe('');
    find('[role="button"][aria-label="Accent palette"]').click();
    accentPreset().click();
    expect(accent.textContent).toBe('ff5c5c');
  });

  it('does not add a style rule for a color that is typed (D19, AC-08)', () => {
    const swatch = find('[role="button"][aria-label="Accent palette"]');
    const editor = find('[role="textbox"][aria-label="Accent"]');
    const before = rules.mock.calls.length;
    for (let index = 0; index < 30; index += 1) {
      const color = (0x100000 + index * 0x3a5b7).toString(16).padStart(6, '0');
      typeInto(editor, color);
      expect(swatch.style.getPropertyValue('--_color')).toBe(`#${color}`);
    }
    expect(rules.mock.calls.length).toBe(before);
  });
});
