export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PartRecord {
  /** Relative to the content box of the host. */
  box: Box;
  text: string;
  style: Record<string, string>;
}

export interface FirstPaint {
  styledElements: number;
  withoutClass: number;
  withoutRule: number;
  rulesWithUndefined: number;
}

export interface Capture {
  scenario: string;
  build: string;
  sheets: string[];
  order: string;
  collectorHash: string;
  engine: string;
  viewport: { width: number; height: number };
  host: { box: Box; content: Box; style: Record<string, string> } | null;
  parts: Partial<Record<string, PartRecord>>;
  /** Set once, synchronously after the element is upgraded (V08). */
  firstPaint?: FirstPaint;
}
