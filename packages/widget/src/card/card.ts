import { barTimings, equalizerBars } from '@em-spotify/shared/equalizer';
import { texts } from '@em-spotify/shared/texts';
import { formatTime } from '@em-spotify/shared/time';
import type { Track } from '@em-spotify/shared/types';
import { computed, effect, signal, ThemeProvider, untracked } from 'ecmact';
import { logoMarkup } from '#widget/card/logo.ts';
import {
  Backdrop,
  Bar,
  Body,
  Card,
  Cover,
  CoverImage,
  Dot,
  Fill,
  LabelText,
  Line,
  Logo,
  Scrim,
  Status,
  Times,
  TimeText,
  Track as TrackBar,
  Wave,
} from '#widget/card/parts.ts';
import {
  createCommon,
  hiddenWhenIdle,
  hides,
  timingStyle,
  whileConnected,
} from '#widget/lib/common.ts';
import { createNowPlaying, followCoverAccent } from '#widget/lib/now-playing.ts';
import type { Snapshot } from '#widget/lib/player.ts';
import type { Builder } from '#widget/lib/props.ts';
import { createSwap } from '#widget/lib/swap.ts';

const unplayedOpacity = '0.28';
const barsColor = 'var(--widget-bars, var(--_bars))';
const progressColor = 'var(--widget-progress, var(--_progress))';

const positionOf = (snapshot: Snapshot, track: Track): number => {
  const elapsed = snapshot.data.state === 'playing' ? performance.now() - snapshot.receivedAt : 0;
  return Math.min(track.durationMs, track.progressMs + elapsed);
};

export const buildCard: Builder = (host, attrs) => {
  const common = createCommon(host, attrs);
  const { accent, options, palette, ready, theme } = common;
  const { player, state, track } = createNowPlaying(attrs, options, ready);
  followCoverAccent(accent, options, track);

  // computed, read by `$` props (a styled element takes a value or a signal, not a function), by
  // more than one place, or by an effect. Where only one child or attribute reads a value, it
  // is a function in the markup (M05, section 7.5).
  const idle = computed(() => state.value === 'idle');
  const trackId = computed(() => track.value?.id ?? null, Object.is);
  // Object.is: `track` is a new object on every poll; an equal address must not reset `src`
  const coverUrl = computed(() => track.value?.coverUrl ?? '', Object.is);
  const playing = computed(() => state.value === 'playing');
  const horizontal = computed(() => options.value.layout === 'horizontal');
  const square = computed(
    () => options.value.layout === 'square' && track.value !== null,
    Object.is,
  );
  const bleed = computed(
    () =>
      options.value.coverBleed &&
      options.value.layout !== 'square' &&
      !options.value.hide.includes('cover') &&
      track.value !== null,
    Object.is,
  );
  const href = computed(() => (options.value.link ? (track.value?.url ?? '') : ''), Object.is);
  const linked = computed(() => href.value !== '', Object.is);
  const backdropUrl = computed(
    () => (options.value.coverBlur && options.value.layout !== 'square' ? coverUrl.value : ''),
    Object.is,
  );
  const backdropShown = computed(() => backdropUrl.value !== '');
  const timings = computed(() => barTimings(trackId.value ?? '', equalizerBars));
  const title = computed(() => track.value?.title ?? '', Object.is);
  const artist = computed(() => track.value?.artists.join(', ') ?? '', Object.is);
  const album = computed(() => track.value?.album ?? '', Object.is);
  const total = computed(() => formatTime(track.value?.durationMs ?? 0), Object.is);
  const labelTextHidden = computed(() => !idle.value && options.value.hide.includes('label'));
  const statusHidden = computed(() => labelTextHidden.value && options.value.hide.includes('logo'));

  // the values of the `data-*` attributes; a function in an object literal with such a key is
  // not allowed by the naming rule when it is written in place
  const layoutName = (): string => options.value.layout;
  const blurName = (): string => String(options.value.coverBlur);
  const bleedName = (): string => String(bleed.value);

  const elapsed = signal('0:00');
  const swap = createSwap();
  const bars: HTMLElement[] = [];
  const lit: string[] = [];
  let fill: HTMLElement | undefined;

  const paintBars = (position: number, current: Track): void => {
    const fraction = position / current.durationMs;
    const showProgress = !options.peek().hide.includes('wave-progress');
    bars.forEach((bar, index) => {
      const played = showProgress && (index + 0.5) / equalizerBars <= fraction;
      const style = !showProgress
        ? `1|${barsColor}`
        : played
          ? `1|${progressColor}`
          : `${unplayedOpacity}|${barsColor}`;
      if (lit[index] !== style) {
        lit[index] = style;
        const [opacity = '1', background = ''] = style.split('|');
        bar.style.opacity = opacity;
        bar.style.background = background;
      }
    });
  };

  const paint = (snapshot: Snapshot | null): void => {
    const playingTrack = snapshot?.data.track;
    if (!snapshot || !playingTrack) {
      return;
    }
    const position = positionOf(snapshot, playingTrack);
    elapsed.value = formatTime(position);
    if (fill) {
      fill.style.width = `${(position / playingTrack.durationMs) * 100}%`;
    }
    paintBars(position, playingTrack);
  };

  const card = Card(
    {
      'data-part': 'card',
      'data-state': state,
      'data-layout': layoutName,
      'data-blur': blurName,
      'data-bleed': bleedName,
      $horizontal: horizontal,
      $bleed: bleed,
      $square: square,
      $linked: linked,
      href,
      target: '_blank',
      rel: 'noopener noreferrer',
      // the colors that follow the cover are custom properties: a style text per color would add
      // a rule to the shadow root for every track (D10, P02)
      style: () => ({
        '--_accent': palette.value.accent,
        '--_bars': palette.value.bars,
        '--_progress': palette.value.progress,
      }),
      onclick: (event) => {
        if (!href.peek()) {
          event.preventDefault();
        }
      },
    },
    Backdrop({
      'data-part': 'backdrop',
      ref: swap.backdrop,
      $shown: backdropShown,
      style: () => ({
        '--_cover': backdropUrl.value
          ? `url("${backdropUrl.value.replace(/["\\]/g, '')}")`
          : 'none',
      }),
    }),
    Cover(
      {
        'data-part': 'cover',
        $hidden: hiddenWhenIdle(idle, options, 'cover'),
        $horizontal: horizontal,
        $bleed: bleed,
        $square: square,
      },
      CoverImage({ alt: '', ref: swap.cover, src: coverUrl }),
    ),
    Scrim({
      'data-part': 'scrim',
      $hidden: computed(() => !square.value || idle.value || options.value.hide.includes('cover')),
    }),
    Body(
      { $square: square, $bleed: bleed, $horizontal: horizontal },
      Status(
        { 'data-part': 'label', $hidden: statusHidden, $idle: idle, $square: square },
        Dot({ 'data-part': 'dot', $state: state }),
        LabelText({ 'data-part': 'label-text', $hidden: labelTextHidden }, () => {
          const dictionary = texts[options.value.lang];
          return state.value === 'idle' ? dictionary.idle : dictionary[state.value];
        }),
        Logo({ 'data-part': 'logo', $hidden: hides(options, 'logo'), html: logoMarkup }),
      ),
      Line(
        {
          'data-part': 'title',
          ref: swap.line,
          $hidden: hiddenWhenIdle(idle, options, 'title'),
          $size: computed(() => (horizontal.value ? 20 : 24)),
          $strong: true,
        },
        title,
      ),
      Line(
        {
          'data-part': 'artist',
          ref: swap.line,
          $hidden: hiddenWhenIdle(idle, options, 'artist'),
          $size: computed(() => (horizontal.value ? 14 : 15)),
          $tone: 'muted',
        },
        artist,
      ),
      Line(
        {
          'data-part': 'album',
          ref: swap.line,
          $hidden: hiddenWhenIdle(idle, options, 'album'),
          $size: 13,
          $tone: 'dim',
        },
        album,
      ),
      Wave(
        {
          'data-part': 'equalizer',
          ref: swap.line,
          $hidden: hiddenWhenIdle(idle, options, 'equalizer'),
        },
        // the 40 bars never change in number, so they stay a plain array (section 7.5)
        Array.from({ length: equalizerBars }, (_, index) =>
          Bar({
            'data-part': 'bar',
            $live: playing,
            style: () => timingStyle(timings.value.at(index)),
            ref: (element) => {
              bars.push(element);
            },
          }),
        ),
      ),
      Times(
        {
          'data-part': 'progress',
          ref: swap.line,
          $hidden: hiddenWhenIdle(idle, options, 'progress'),
        },
        TimeText({ 'data-part': 'elapsed' }, elapsed),
        TrackBar(
          { 'data-part': 'track' },
          Fill({
            'data-part': 'fill',
            ref: (element) => {
              fill = element;
            },
          }),
        ),
        TimeText({ 'data-part': 'total', $end: true }, total),
      ),
    ),
  );

  // repaints at once when an answer arrives, the frame loop does the rest
  effect(() => {
    const snapshot = player.snapshot;
    untracked(() => {
      paint(snapshot);
    });
  });

  let previousId: string | undefined;
  effect(() => {
    const id = trackId.value ?? undefined;
    if (previousId !== undefined && id !== undefined && id !== previousId) {
      swap.run();
    }
    previousId = id;
  });
  whileConnected(() => swap.stop);

  whileConnected(() => {
    let frame = requestAnimationFrame(function loop() {
      paint(player.snapshot);
      frame = requestAnimationFrame(loop);
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  });

  return ThemeProvider({ theme }, card);
};
