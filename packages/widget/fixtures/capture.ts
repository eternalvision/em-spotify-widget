import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArguments } from './arguments.ts';
import type { Capture } from './types.ts';
import { configuratorScenarios, scenarios } from './scenarios.ts';

/**
 * Drives the Shuriken browser pane (`shuriken browser goto | eval | screenshot | logs | resize`)
 * against the fixture server (`npx vite --config packages/widget/fixtures/vite.config.ts`, port 5190) and writes
 * captures. Run from the project directory:
 *
 *   node packages/widget/fixtures/capture.ts prepare --build 3x
 *   node packages/widget/fixtures/capture.ts capture --build 2x --out .baseline.local/captures/2x/clean --tab <id>
 *
 * Commands: prepare, capture, filmstrip, rows. Options: --build, --out, --tab, --sheets a,b,
 * --order before|after, --only N1,N2, --motion none|reduce, --width, --height, --no-shots.
 */

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..', '..');
const origin = 'http://127.0.0.1:5190';
const filmstripTimes = [0, 150, 300, 520, 650];
const hashedFiles = [
  'collector.ts',
  'stub.ts',
  'page-support.ts',
  'scenarios.ts',
  'scenarios-page.ts',
  'configurator-page.ts',
  'cover.svg',
  ...readdirSync(join(here, 'hostile')).map((file) => `hostile/${file}`),
];

export const hashOfFixtures = (): string =>
  createHash('sha256')
    .update(hashedFiles.map((file) => readFileSync(join(here, file), 'utf8')).join('\0'))
    .digest('hex')
    .slice(0, 16);

const options = parseArguments(process.argv.slice(2));

const option = (name: string, fallback = ''): string => options.values.get(name) ?? fallback;

const shuriken = (...args: string[]): string => {
  const tab = option('tab', process.env.SHURIKEN_TAB ?? '');
  return execFileSync('shuriken', ['browser', ...args, ...(tab ? ['--tab', tab] : [])], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    cwd: root,
  });
};

/** The JSON text of the value of a script run in the page. */
const evaluateText = (js: string): string => {
  const text = shuriken('eval', '--json', js);
  if (text.includes('\u2022')) {
    throw new Error('the answer of the browser command has masked characters');
  }
  const answer = JSON.parse(text) as { result?: { resultJson?: string; truncated?: boolean } };
  if (answer.result?.truncated) {
    throw new Error('the eval answer is truncated');
  }
  return answer.result?.resultJson ?? 'null';
};

const chunk = 12_000;

/** A value that is too large for one eval answer is read in slices of its JSON text. */
const evaluateLargeText = (expression: string): string => {
  const length = Number(evaluateText(`(window.__json = JSON.stringify(${expression})).length`));
  const parts: string[] = [];
  for (let start = 0; start < length; start += chunk) {
    const slice = JSON.parse(
      evaluateText(`window.__json.slice(${String(start)}, ${String(start + chunk)})`),
    ) as string;
    parts.push(slice);
  }
  return parts.join('');
};

/** The console lines of the page that was opened last, without the noise of the dev server. */
const pageConsole = (): string => {
  const lines = shuriken('logs', '--max', '300').split('\n');
  const start = lines.findLastIndex((line) => line.includes('fixture-start'));
  return `${lines
    .slice(Math.max(0, start))
    .filter((line) => !line.includes('[vite]') && !/^\s+GET /.test(line))
    .join('\n')}\n`;
};

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

interface PageState {
  href: string;
  ready: boolean | undefined;
  error: string | undefined;
}

const open = async (url: string): Promise<void> => {
  shuriken('goto', url);
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const state = JSON.parse(
      evaluateText('({ href: location.href, ready: window.__ready, error: window.__error })'),
    ) as PageState;
    if (state.href === url && state.ready) {
      if (state.error) {
        throw new Error(`${url}: ${state.error}`);
      }
      return;
    }
    await sleep(250);
  }
  throw new Error(`${url}: the page did not get ready`);
};

const urlOf = (page: string, query: Record<string, string>): string =>
  `${origin}/${page}.html?${new URLSearchParams(query).toString()}`;

const sheets = option('sheets').split(',').filter(Boolean);
const build = option('build', '3x');
const out = option('out');
const only = option('only').split(',').filter(Boolean);
const shots = option('no-shots') !== 'true';

const save = (name: string, text: string): void => {
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, name), text);
};

const prepare = (): void => {
  const target = join(root, '.compare.local', build);
  const source =
    build === '2x' ? join(root, '.baseline.local', '2x') : join(root, 'packages', 'widget', 'dist');
  if (!existsSync(source)) {
    throw new Error(`no build at ${source}`);
  }
  rmSync(target, { recursive: true, force: true });
  cpSync(source, target, { recursive: true });
  console.warn(`copied ${source} to ${target}`);
};

const captureAll = async (): Promise<void> => {
  const hash = hashOfFixtures();
  const ids = [
    ...scenarios.filter((scenario) => !scenario.newBehaviour || build === '3x').map((s) => s.id),
    ...configuratorScenarios,
    'G2b',
  ].filter((id) => only.length === 0 || only.includes(id));
  for (const id of ids) {
    const configurator = id.startsWith('G');
    const url = urlOf(configurator ? 'configurator' : 'scenarios', {
      build,
      scenario: id,
      sheets: sheets.join(','),
      order: option('order', 'before'),
      motion: option('motion', 'none'),
      hash,
    });
    await open(url);
    const capture = JSON.parse(evaluateLargeText('window.__capture')) as Capture;
    save(`${id}.json`, `${JSON.stringify(capture, null, 1)}\n`);
    save(`${id}.console.txt`, pageConsole());
    if (shots) {
      shuriken('screenshot', join(out, `${id}.png`));
    }
    console.warn(`${id}: ${Object.keys(capture.parts).length} parts`);
  }
};

const filmstrip = async (): Promise<void> => {
  const hash = hashOfFixtures();
  const motion = option('motion', 'none');
  await open(
    urlOf('scenarios', {
      build,
      scenario: 'N1',
      mode: 'change',
      motion,
      sheets: sheets.join(','),
      hash,
    }),
  );
  const summary: unknown = JSON.parse(evaluateText('window.__result'));
  const frames: unknown[] = [];
  for (const time of filmstripTimes) {
    frames.push(JSON.parse(evaluateLargeText(`window.seekFilmstrip(${String(time)})`)));
    if (shots) {
      shuriken('screenshot', join(out, `track-change-${motion}-${String(time)}ms.png`));
    }
  }
  save(`track-change-${motion}.json`, `${JSON.stringify({ hash, summary, frames }, null, 1)}\n`);
  console.warn(`track change (${motion}): ${JSON.stringify(summary)}`);
};

const rows = async (): Promise<void> => {
  const results: unknown[] = [];
  for (const id of ['L1', 'L2', 'L3', 'L4', 'L5']) {
    await open(urlOf('scenarios', { build, scenario: id, mode: 'rows', hash: hashOfFixtures() }));
    results.push(JSON.parse(evaluateText('window.__result')));
  }
  save(`rows-between-polls-${build}.json`, `${JSON.stringify(results, null, 1)}\n`);
  console.warn(JSON.stringify(results));
};

const commands: Partial<Record<string, () => void | Promise<void>>> = {
  prepare,
  capture: captureAll,
  filmstrip,
  rows,
  hash: () => {
    console.warn(hashOfFixtures());
  },
};

const main = async (): Promise<void> => {
  if (out) {
    mkdirSync(out, { recursive: true });
  }
  const command = commands[options.command];
  if (!command) {
    throw new Error(`usage: capture.ts <${Object.keys(commands).join('|')}> [options]`);
  }
  if (options.command !== 'prepare' && options.command !== 'hash') {
    shuriken('resize', option('width', '900'), option('height', '700'));
  }
  await command();
};

main().catch((error: unknown) => {
  console.error(error instanceof Error ? (error.stack ?? error.message) : error);
  process.exitCode = 1;
});
