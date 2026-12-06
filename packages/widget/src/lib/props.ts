import { type AttributeName, attributeNames } from '@em-spotify/shared/options';
import type { Child } from 'ecmact';

type Name = AttributeName | 'api';

const names: readonly Name[] = [...attributeNames, 'api'];

/**
 * The attributes of the widgets for `defineWidget`. The default of every one is `''`: 3.x cannot
 * default to `null`, so the value of an attribute is read raw from the host (D4) and the prop is
 * read only to follow the attribute.
 */
export const attributes: Readonly<Record<string, string>> = Object.fromEntries(
  names.map((name) => [name, '']),
);

/** Reads an attribute of the host: `null` when absent, `''` when empty, the text otherwise. */
export type Reader = (name: Name) => string | null;

/** What a builder gets of the attributes. */
export interface Attrs {
  /** Reads an attribute and makes the calling reactive function follow it. */
  read: Reader;
  /** Reads an attribute without following it. */
  peek: Reader;
}

/** What a builder gets: the host and its attributes. */
export type Builder = (host: HTMLElement, attrs: Attrs) => Child;

/**
 * The one adapter between the props of `defineWidget` and the raw attributes of the host (D4).
 *
 * @param host - The host element of the widget.
 * @param props - The props of `defineWidget`, one per attribute.
 * @returns The two readers.
 */
export const createAttrs = (host: HTMLElement, props: Readonly<Record<string, string>>): Attrs => ({
  read: (name) => {
    // reading the prop is what makes the calling reactive function follow the attribute
    Reflect.get(props, name);
    return host.getAttribute(name);
  },
  peek: (name) => host.getAttribute(name),
});

const scriptOrigin = ((): string =>
  document.currentScript instanceof HTMLScriptElement && document.currentScript.src
    ? new URL(document.currentScript.src).origin
    : location.origin)();

export const endpointOf = (
  api: string | null,
  path: string,
  query: Record<string, string> = {},
): string => {
  const search = new URLSearchParams(query).toString();
  return `${(api ?? scriptOrigin).replace(/\/$/, '')}${path}${search ? `?${search}` : ''}`;
};
