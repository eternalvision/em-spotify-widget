import type { BarTiming } from '@em-spotify/shared/equalizer';
import { type CardOptions, type HideablePart, parseOptions } from '@em-spotify/shared/options';
import { resolvePalette } from '@em-spotify/shared/palette';
import { computed, effect, type ReadonlySignal, signal, untracked } from 'ecmact';
import type { Attrs } from '#widget/lib/props.ts';

export const systemFont =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";

interface CommonConfig {
  radius?: (explicit: boolean, radius: number) => number;
}

/**
 * Runs `start` while the widget is on the page and runs the function it returns when the widget
 * leaves. The body of `start` is untracked, so a signal it reads does not restart the resource.
 *
 * Call it only at the top level of a builder, while `render` runs. An effect created later, in a
 * callback, a timer or another effect, has no owner and would never stop.
 *
 * `start` runs during `render`, before the content of the widget is attached to the host. Work
 * that needs layout (a measured size, a position) does not belong in it: do it in the frame loop
 * or later.
 *
 * @param start - Starts the resource and returns the function that stops it.
 */
export const whileConnected = (start: () => (() => void) | undefined): void => {
  effect(() => untracked(start));
};

/**
 * Creates the state every widget shares. Call it at the top level of a builder: it also keeps the
 * styles of the host (S06) in step with the options.
 *
 * @param host - The host element of the widget.
 * @param attrs - The readers of the attributes.
 * @param config - What differs between the widgets.
 * @returns The shared signals and the theme.
 */
export const createCommon = (host: HTMLElement, attrs: Attrs, config: CommonConfig = {}) => {
  const accent = signal<string | null>(null);
  const ready = signal(false);
  // computed: options are read in many places, and peeked at by pollers and handlers
  const options = computed(() => parseOptions(attrs.read));
  // computed: the palette with the cover accent; it feeds only the custom properties
  // --_accent, --_bars and --_progress (D10), and the card peeks at it
  const palette = computed(() => resolvePalette(options.value, accent.value));
  // computed: `ThemeProvider` takes an object or a signal. It is built from the palette without
  // the cover accent, so it stays the same object while the cover changes (D22)
  const theme = computed(() => ({
    ...resolvePalette(options.value, null),
    padding: options.value.padding,
    gap: options.value.gap,
    radius: config.radius
      ? config.radius(attrs.read('radius') !== null, options.value.radius)
      : options.value.radius,
    font: options.value.font ?? systemFont,
  }));
  effect(() => {
    host.style.display = 'block';
    host.style.width = `${options.value.width}px`;
    host.style.maxWidth = '100%';
    host.style.opacity = ready.value ? '1' : '0';
    host.style.transition = 'opacity 180ms ease-out';
  });
  return { accent, options, palette, ready, theme };
};

/**
 * The custom properties of one equalizer bar.
 *
 * @param timing - The timing of the bar, or `undefined` for a bar that does not exist.
 */
export const timingStyle = (timing: BarTiming | undefined): Record<string, string> =>
  timing
    ? {
        '--d': `${timing.duration}s`,
        '--delay': `${timing.delay}s`,
        '--lo': String(timing.low),
        '--hi': String(timing.high),
      }
    : {};

/**
 * True while a part is hidden by the `hide` option. It compares with `Object.is`, so an options
 * change that leaves the answer alone tells nobody.
 *
 * @param options - The options of the widget.
 * @param part - The part.
 */
export const hides = (options: ReadonlySignal<CardOptions>, part: HideablePart) =>
  computed(() => options.value.hide.includes(part), Object.is);

/**
 * True while a part is hidden by the `hide` option or the widget is idle.
 *
 * @param idle - True while nothing plays.
 * @param options - The options of the widget.
 * @param part - The part.
 */
export const hiddenWhenIdle = (
  idle: ReadonlySignal<boolean>,
  options: ReadonlySignal<CardOptions>,
  part: HideablePart,
) => computed(() => idle.value || options.value.hide.includes(part), Object.is);
