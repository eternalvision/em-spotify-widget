import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Box, Capture, PartRecord } from './types.ts';

export interface Difference {
  scenario: string;
  part: string;
  property: string;
  left: string;
  right: string;
}

export interface CompareOptions {
  /** Largest allowed difference of a box value, in px. */
  tolerance?: number;
  /** Skip the box and the style of the host (for clean against hostile of the same build). */
  skipHost?: boolean;
  /**
   * Gives the parts that have no `data-part` (`img:`, `iframe:` ...) their index in the order of
   * their position on the page (then text and style), not of the walk. The 2.x build walks nested shadow roots, so the
   * same elements can come in another order than in 3.x.
   */
  sortUnnamed?: boolean;
}

const boxKeys = ['x', 'y', 'width', 'height'] as const;

const compareBox = (
  scenario: string,
  part: string,
  label: string,
  left: Box,
  right: Box,
  tolerance: number,
): Difference[] =>
  boxKeys.flatMap((key) =>
    Math.abs(left[key] - right[key]) > tolerance
      ? [
          {
            scenario,
            part,
            property: `${label}.${key}`,
            left: String(left[key]),
            right: String(right[key]),
          },
        ]
      : [],
  );

const compareStyle = (
  scenario: string,
  part: string,
  left: Record<string, string>,
  right: Record<string, string>,
): Difference[] =>
  [...new Set([...Object.keys(left), ...Object.keys(right)])].flatMap((property) =>
    left[property] === right[property]
      ? []
      : [
          {
            scenario,
            part,
            property,
            left: left[property] ?? '(missing)',
            right: right[property] ?? '(missing)',
          },
        ],
  );

const byPosition = (a: PartRecord, b: PartRecord): number =>
  a.box.y - b.box.y ||
  a.box.x - b.box.x ||
  a.box.width - b.box.width ||
  a.box.height - b.box.height ||
  a.text.localeCompare(b.text) ||
  JSON.stringify(a.style).localeCompare(JSON.stringify(b.style));

/** Renumbers the parts without `data-part` by position (see `CompareOptions.sortUnnamed`). */
const renumberUnnamed = (parts: Capture['parts']): Capture['parts'] => {
  const groups = new Map<string, PartRecord[]>();
  const named: Capture['parts'] = {};
  Object.entries(parts).forEach(([key, part]) => {
    const name = key.slice(0, key.lastIndexOf('#'));
    if (!part || !name.includes(':')) {
      named[key] = part;
      return;
    }
    groups.set(name, [...(groups.get(name) ?? []), part]);
  });
  groups.forEach((group, name) => {
    group.sort(byPosition).forEach((part, index) => {
      named[`${name}#${String(index)}`] = part;
    });
  });
  return named;
};

export const compareCaptures = (
  left: Capture,
  right: Capture,
  options: CompareOptions = {},
): Difference[] => {
  const tolerance = options.tolerance ?? 0.5;
  const scenario = left.scenario;
  const found: Difference[] = [];
  if (left.collectorHash !== right.collectorHash) {
    found.push({
      scenario,
      part: '(capture)',
      property: 'collectorHash',
      left: left.collectorHash,
      right: right.collectorHash,
    });
    return found;
  }
  if (!options.skipHost) {
    if (left.host && right.host) {
      found.push(
        ...compareBox(scenario, '(host)', 'box', left.host.box, right.host.box, tolerance),
        ...compareStyle(scenario, '(host)', left.host.style, right.host.style),
      );
    } else if ((left.host === null) !== (right.host === null)) {
      found.push({
        scenario,
        part: '(host)',
        property: 'present',
        left: String(left.host !== null),
        right: String(right.host !== null),
      });
    }
  }
  const leftParts = options.sortUnnamed ? renumberUnnamed(left.parts) : left.parts;
  const rightParts = options.sortUnnamed ? renumberUnnamed(right.parts) : right.parts;
  const names = [...new Set([...Object.keys(leftParts), ...Object.keys(rightParts)])];
  names.forEach((name) => {
    const a = leftParts[name];
    const b = rightParts[name];
    if (!a || !b) {
      found.push({
        scenario,
        part: name,
        property: 'present',
        left: String(a !== undefined),
        right: String(b !== undefined),
      });
      return;
    }
    found.push(...compareBox(scenario, name, 'box', a.box, b.box, tolerance));
    if (a.text !== b.text) {
      found.push({ scenario, part: name, property: 'text', left: a.text, right: b.text });
    }
    found.push(...compareStyle(scenario, name, a.style, b.style));
  });
  return found;
};

const scenarioFiles = (directory: string): string[] =>
  existsSync(directory) ? readdirSync(directory).filter((file) => file.endsWith('.json')) : [];

const read = (directory: string, file: string): Capture =>
  JSON.parse(readFileSync(join(directory, file), 'utf8')) as Capture;

/** Compares every `<scenario>.json` of two folders; a scenario missing on one side is a difference. */
export const compareFolders = (
  left: string,
  right: string,
  options: CompareOptions = {},
): { scenarios: number; differences: Difference[] } => {
  const leftFiles = scenarioFiles(left);
  const rightFiles = scenarioFiles(right);
  const files = [...new Set([...leftFiles, ...rightFiles])].sort();
  const differences = files.flatMap((file) => {
    const scenario = file.replace(/\.json$/, '');
    if (!leftFiles.includes(file) || !rightFiles.includes(file)) {
      return [
        {
          scenario,
          part: '(capture)',
          property: 'present',
          left: String(leftFiles.includes(file)),
          right: String(rightFiles.includes(file)),
        },
      ];
    }
    return compareCaptures(read(left, file), read(right, file), options);
  });
  return { scenarios: files.length, differences };
};

const main = (argv: string[]): number => {
  const folders = argv.filter((argument) => !argument.startsWith('--'));
  const [left, right] = folders;
  if (!left || !right) {
    console.error(
      'usage: compare.ts <folder> <folder> [--skip-host] [--sort-unnamed] [--tolerance=<px>]',
    );
    return 2;
  }
  const tolerance = argv.find((argument) => argument.startsWith('--tolerance='))?.split('=')[1];
  const { scenarios, differences } = compareFolders(left, right, {
    skipHost: argv.includes('--skip-host'),
    sortUnnamed: argv.includes('--sort-unnamed'),
    ...(tolerance === undefined ? {} : { tolerance: Number(tolerance) }),
  });
  differences.forEach((difference) => {
    console.error(
      `${difference.scenario} | ${difference.part} | ${difference.property} | ${difference.left} != ${difference.right}`,
    );
  });
  console.warn(`${scenarios} scenarios compared, ${differences.length} differences`);
  return differences.length === 0 ? 0 : 1;
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
