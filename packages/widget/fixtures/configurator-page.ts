import {
  collect,
  configuratorSelector,
  deepAll,
  nextFrame,
  settleAnimations,
} from './collector.ts';
import { applySheets, finish, paramsOf, waitFor } from './page-support.ts';
import { configuratorAnswers } from './scenarios.ts';
import { installStub } from './stub.ts';

const params = paramsOf();

const find = (selector: string, text?: string): HTMLElement => {
  const found = deepAll(document.body, selector).find(
    (element) => text === undefined || element.textContent.trim() === text,
  );
  if (!found) {
    throw new Error(`nothing matches ${selector} ${text ?? ''}`);
  }
  return found;
};

const press = async (selector: string, text?: string): Promise<void> => {
  find(selector, text).click();
  await nextFrame();
  await nextFrame();
};

/** G1 first view; G2 the theme select open; G2b the accent palette open; G3 "Top tracks", tab "Iframe". */
const steps = new Map<string, () => Promise<void>>([
  ['G1', () => Promise.resolve()],
  ['G2', () => press('[aria-label="Theme"]')],
  [
    'G2b',
    async () => {
      await press('[role="tab"]', 'Colors');
      await press('[aria-label="Accent palette"]');
    },
  ],
  [
    'G3',
    async () => {
      await press('[aria-label="Widget"]');
      await press('[role="option"]', 'Top tracks');
      await press('[role="tab"]', 'Iframe');
    },
  ],
]);

const run = async (): Promise<void> => {
  const step = steps.get(params.scenario);
  if (!step) {
    throw new Error(`unknown scenario ${params.scenario}`);
  }
  installStub(configuratorAnswers, params.motion === 'reduce');
  await applySheets(params.sheets);
  const html = await (await fetch(`/${params.build}/index.html`)).text();
  const source = /<script[^>]*type="module"[^>]*src="([^"]+)"/.exec(html)?.[1];
  if (!source) {
    throw new Error('no entry script in index.html');
  }
  const entry = document.createElement('script');
  entry.type = 'module';
  entry.src = `/${params.build}${source}`;
  document.head.append(entry);
  await waitFor(() => deepAll(document.body, '[role="combobox"]').length > 0, 'the configurator');
  await waitFor(
    () => deepAll(document.body, 'spotify-widget, [data-part="card"]').length > 0,
    'the preview',
  );
  await new Promise((resolve) => setTimeout(resolve, 600));
  await step();
  await new Promise((resolve) => setTimeout(resolve, 400));
  settleAnimations();
  await nextFrame();
  window.__capture = collect({
    scenario: params.scenario,
    build: params.build,
    sheets: params.sheets,
    order: params.order,
    hash: params.hash,
    selector: configuratorSelector,
    host: document.querySelector('#app'),
  });
};

finish(run);
