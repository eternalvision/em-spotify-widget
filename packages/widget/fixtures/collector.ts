import type { Box, Capture, FirstPaint, PartRecord } from './types.ts';

/**
 * Reads, for the host and for every part, the box and the computed properties that the
 * comparison needs (section 7.3 of the specification and plan 3.7). The capture carries a hash
 * of this file, of the stub, of the page scripts and of the stylesheets.
 */

export const computedProperties = [
  'display',
  'position',
  'width',
  'height',
  'padding',
  'margin',
  'gap',
  'border-radius',
  'background-color',
  'background-image',
  'color',
  'font-family',
  'font-size',
  'font-weight',
  'line-height',
  'letter-spacing',
  'opacity',
  'box-shadow',
  'animation-name',
  'animation-duration',
  'font-style',
  'text-transform',
  'text-align',
] as const;

export const widgetSelector = '[data-part]';
export const configuratorSelector =
  '[data-part], [role], iframe, img, h1, p, button, input, textarea';

export const deepAll = (root: ParentNode, selector: string): HTMLElement[] => {
  const found = [...root.querySelectorAll<HTMLElement>(selector)];
  root.querySelectorAll('*').forEach((element) => {
    if (element.shadowRoot) {
      found.push(...deepAll(element.shadowRoot, selector));
    }
  });
  return found;
};

const deepElements = (root: ParentNode): Element[] => {
  const found = [...root.querySelectorAll('*')];
  [...found].forEach((element) => {
    if (element.shadowRoot) {
      found.push(...deepElements(element.shadowRoot));
    }
  });
  return found;
};

/** Text of an element including what sits in its shadow root, not what sits in `<style>`. */
const deepText = (node: Node): string => {
  if (node instanceof Text) {
    return node.data;
  }
  if (!(node instanceof Element) || node.localName === 'style' || node.localName === 'script') {
    return '';
  }
  const children = node.shadowRoot ? node.shadowRoot.childNodes : node.childNodes;
  return [...children].map(deepText).join('');
};

export const textOf = (element: Element): string => deepText(element).replace(/\s+/g, ' ').trim();

const pixels = (value: string): number => Number.parseFloat(value) || 0;

const round = (value: number): number => Math.round(value * 1000) / 1000;

/** Long digit runs are masked by the output of the browser command, so values are rounded. */
export const roundNumbers = (text: string): string =>
  text.replace(/-?\d+\.\d{4,}/g, (value) => String(round(Number(value))));

const boxOf = (element: Element): Box => {
  const { x, y, width, height } = element.getBoundingClientRect();
  return { x: round(x), y: round(y), width: round(width), height: round(height) };
};

const styleOf = (element: Element): Record<string, string> => {
  const style = getComputedStyle(element);
  return Object.fromEntries(
    computedProperties.map((property) => [
      property,
      roundNumbers(style.getPropertyValue(property)),
    ]),
  );
};

/** The content box of the host, in the same coordinates as `boxOf`. */
const contentBoxOf = (host: Element): Box => {
  const box = boxOf(host);
  const style = getComputedStyle(host);
  const left = pixels(style.borderLeftWidth) + pixels(style.paddingLeft);
  const right = pixels(style.borderRightWidth) + pixels(style.paddingRight);
  const top = pixels(style.borderTopWidth) + pixels(style.paddingTop);
  const bottom = pixels(style.borderBottomWidth) + pixels(style.paddingBottom);
  return {
    x: round(box.x + left),
    y: round(box.y + top),
    width: round(box.width - left - right),
    height: round(box.height - top - bottom),
  };
};

const relativeTo = (origin: Box, box: Box): Box => ({
  x: round(box.x - origin.x),
  y: round(box.y - origin.y),
  width: box.width,
  height: box.height,
});

const nameOf = (element: HTMLElement): string => {
  const part = element.dataset.part;
  if (part) {
    return part;
  }
  const label = element.getAttribute('aria-label') ?? textOf(element).slice(0, 24);
  const role = element.getAttribute('role') ?? element.localName;
  return `${role}:${label}`;
};

export const partsOf = (
  host: Element,
  selector: string,
  origin: Box,
): Record<string, PartRecord> => {
  const counts = new Map<string, number>();
  const parts: Record<string, PartRecord> = {};
  deepAll(host.shadowRoot ?? host, selector).forEach((element) => {
    const name = nameOf(element);
    const index = counts.get(name) ?? 0;
    counts.set(name, index + 1);
    parts[`${name}#${index}`] = {
      box: relativeTo(origin, boxOf(element)),
      text: textOf(element),
      style: styleOf(element),
    };
  });
  return parts;
};

export const shadowRootsOf = (root: ParentNode): ShadowRoot[] =>
  deepElements(root).flatMap((element) => (element.shadowRoot ? [element.shadowRoot] : []));

/** Finishes transitions and pauses every other animation at time 0 (document and shadow roots). */
export const settleAnimations = (): void => {
  const roots: Array<Document | ShadowRoot> = [document, ...shadowRootsOf(document)];
  const animations = new Set(roots.flatMap((root) => root.getAnimations()));
  animations.forEach((animation) => {
    if (animation instanceof CSSTransition) {
      animation.finish();
    } else {
      animation.pause();
      animation.currentTime = 0;
    }
  });
};

export const imagesLoaded = (root: ParentNode): boolean =>
  deepAll(root, 'img').every((image) => (image as HTMLImageElement).complete);

export const nextFrame = (): Promise<void> =>
  new Promise((resolve) => {
    requestAnimationFrame(() => {
      resolve();
    });
  });

export const firstPaintOf = (host: Element): FirstPaint => {
  const root = host.shadowRoot;
  const rules: string[] = [];
  const read = (sheet: CSSStyleSheet): void => {
    [...sheet.cssRules].forEach((rule) => rules.push(rule.cssText));
  };
  if (root) {
    root.adoptedStyleSheets.forEach(read);
    [...root.styleSheets].forEach(read);
  }
  const styled = root
    ? deepAll(root, '[class]').filter((el) => /(^|\s)em-/.test(el.className))
    : [];
  const classOf = (element: Element): string[] => element.className.split(/\s+/).filter(Boolean);
  return {
    styledElements: styled.length,
    withoutClass: styled.filter((element) => classOf(element).length === 0).length,
    withoutRule: styled.filter(
      (element) =>
        !classOf(element).some(
          (name) => name.startsWith('em-') && rules.some((rule) => rule.includes(`.${name}`)),
        ),
    ).length,
    rulesWithUndefined: rules.filter((rule) => rule.includes('undefined')).length,
  };
};

export interface CollectInput {
  scenario: string;
  build: string;
  sheets: string[];
  order: string;
  hash: string;
  selector: string;
  host: Element | null;
  firstPaint?: FirstPaint;
}

export const collect = (input: CollectInput): Capture => {
  const origin = input.host ? contentBoxOf(input.host) : { x: 0, y: 0, width: 0, height: 0 };
  const capture: Capture = {
    scenario: input.scenario,
    build: input.build,
    sheets: input.sheets,
    order: input.order,
    collectorHash: input.hash,
    engine: navigator.userAgent,
    viewport: { width: innerWidth, height: innerHeight },
    host: input.host
      ? { box: boxOf(input.host), content: origin, style: styleOf(input.host) }
      : null,
    parts: partsOf(input.host ?? document.body, input.selector, origin),
  };
  if (input.firstPaint) {
    capture.firstPaint = input.firstPaint;
  }
  return capture;
};
