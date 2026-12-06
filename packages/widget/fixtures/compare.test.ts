import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { compareCaptures, compareFolders } from './compare.ts';
import type { Capture } from './types.ts';

const capture = (overrides: Partial<Capture> = {}): Capture => ({
  scenario: 'N1',
  build: '2x',
  sheets: [],
  order: 'before',
  collectorHash: 'aaaa',
  engine: 'test',
  viewport: { width: 800, height: 600 },
  host: {
    box: { x: 0, y: 0, width: 400, height: 120 },
    content: { x: 0, y: 0, width: 400, height: 120 },
    style: { display: 'block' },
  },
  parts: {
    'title#0': {
      box: { x: 10, y: 10, width: 100, height: 20 },
      text: 'Song',
      style: { color: 'rgb(255, 255, 255)', 'font-size': '16px' },
    },
  },
  ...overrides,
});

const folders: string[] = [];
const folderWith = (files: Record<string, Capture>): string => {
  const folder = mkdtempSync(join(tmpdir(), 'compare-test-'));
  folders.push(folder);
  mkdirSync(folder, { recursive: true });
  Object.entries(files).forEach(([name, value]) => {
    writeFileSync(join(folder, `${name}.json`), JSON.stringify(value));
  });
  return folder;
};

afterEach(() => {
  folders.splice(0).forEach((folder) => {
    rmSync(folder, { recursive: true, force: true });
  });
});

describe('compareCaptures', () => {
  it('numbers the parts without data-part by position when asked, and still sees a real change', () => {
    const part = (y: number, width: number) => ({
      box: { x: 0, y, width, height: 10 },
      text: '',
      style: { color: 'red' },
    });
    const first = capture({ parts: { 'img:#0': part(0, 284), 'img:#1': part(50, 0) } });
    const swapped = capture({ parts: { 'img:#0': part(50, 0), 'img:#1': part(0, 284) } });
    expect(compareCaptures(first, swapped)).not.toEqual([]);
    expect(compareCaptures(first, swapped, { sortUnnamed: true })).toEqual([]);
    const changed = capture({ parts: { 'img:#0': part(50, 0), 'img:#1': part(0, 300) } });
    expect(compareCaptures(first, changed, { sortUnnamed: true })).not.toEqual([]);
  });

  it('finds no difference in equal captures and in boxes within the tolerance', () => {
    const moved = capture();
    const part = moved.parts['title#0'];
    if (part) {
      part.box.x = 10.4;
    }
    expect(compareCaptures(capture(), capture())).toEqual([]);
    expect(compareCaptures(capture(), moved)).toEqual([]);
  });

  it('names the scenario, the part and the property of a changed value', () => {
    const changed = capture();
    const part = changed.parts['title#0'];
    if (part) {
      part.style.color = 'rgb(0, 0, 0)';
      part.box.width = 120;
    }
    const found = compareCaptures(capture(), changed);
    expect(found).toContainEqual({
      scenario: 'N1',
      part: 'title#0',
      property: 'color',
      left: 'rgb(255, 255, 255)',
      right: 'rgb(0, 0, 0)',
    });
    expect(found.map((difference) => difference.property)).toContain('box.width');
  });

  it('reports a part that exists on one side only', () => {
    expect(compareCaptures(capture(), capture({ parts: {} }))).toEqual([
      { scenario: 'N1', part: 'title#0', property: 'present', left: 'true', right: 'false' },
    ]);
  });

  it('refuses captures made with different collectors', () => {
    expect(compareCaptures(capture(), capture({ collectorHash: 'bbbb' }))).toEqual([
      {
        scenario: 'N1',
        part: '(capture)',
        property: 'collectorHash',
        left: 'aaaa',
        right: 'bbbb',
      },
    ]);
  });

  it('can skip the host when a clean and a hostile capture of one build are compared', () => {
    const hostile = capture();
    if (hostile.host) {
      hostile.host.box.width = 50;
    }
    expect(compareCaptures(capture(), hostile)).not.toEqual([]);
    expect(compareCaptures(capture(), hostile, { skipHost: true })).toEqual([]);
  });
});

describe('compareFolders', () => {
  it('reports a scenario that is missing on one side', () => {
    const result = compareFolders(
      folderWith({ N1: capture(), N2: capture({ scenario: 'N2' }) }),
      folderWith({ N1: capture() }),
    );
    expect(result.differences).toEqual([
      { scenario: 'N2', part: '(capture)', property: 'present', left: 'true', right: 'false' },
    ]);
  });
});
