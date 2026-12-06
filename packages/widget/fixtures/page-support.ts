import { nextFrame } from './collector.ts';
import { hostileSheets } from './scenarios.ts';

export interface PageParams {
  build: string;
  scenario: string;
  sheets: string[];
  order: string;
  motion: string;
  mode: string;
  hash: string;
}

declare global {
  interface Window {
    __ready?: boolean;
    __error?: string;
    __capture?: unknown;
    __result?: unknown;
    seekFilmstrip?: (time: number) => unknown;
    __json?: string;
  }
}

console.warn('fixture-start', location.search);

export const paramsOf = (): PageParams => {
  const query = new URLSearchParams(location.search);
  return {
    build: query.get('build') ?? '3x',
    scenario: query.get('scenario') ?? 'N1',
    sheets: (query.get('sheets') ?? '').split(',').filter(Boolean),
    order: query.get('order') ?? 'before',
    motion: query.get('motion') ?? 'none',
    mode: query.get('mode') ?? 'capture',
    hash: query.get('hash') ?? '',
  };
};

export const applySheets = async (names: string[]): Promise<void> => {
  for (const name of names) {
    if (!hostileSheets.some((sheet) => sheet === name)) {
      throw new Error(`unknown stylesheet ${name}`);
    }
    const style = document.createElement('style');
    style.textContent = await (await fetch(`/hostile/${name}.css?direct`)).text();
    style.dataset.sheet = name;
    document.head.append(style);
  }
};

export const loadScript = (src: string): Promise<void> =>
  new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = () => {
      resolve();
    };
    script.onerror = () => {
      reject(new Error(`cannot load ${src}`));
    };
    document.head.append(script);
  });

/** The clock of the page is frozen by the stub, so the wait counts its own timer steps. */
export const waitFor = async (
  condition: () => boolean,
  what: string,
  timeout = 8000,
): Promise<void> => {
  for (let waited = 0; !condition(); waited += 25) {
    if (waited > timeout) {
      throw new Error(`timeout waiting for ${what}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  await nextFrame();
};

export const finish = (action: () => Promise<void>): void => {
  action().then(
    () => {
      window.__ready = true;
    },
    (error: unknown) => {
      window.__error = error instanceof Error ? error.message : String(error);
      window.__ready = true;
    },
  );
};
