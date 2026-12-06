import { barTimings } from '@em-spotify/shared/equalizer';
import { texts } from '@em-spotify/shared/texts';
import { computed, css, keyframes, styled, ThemeProvider } from 'ecmact';
import { logoMarkup } from '#widget/card/logo.ts';
import { Line, Logo } from '#widget/card/parts.ts';
import { createCommon, hiddenWhenIdle, hides, timingStyle } from '#widget/lib/common.ts';
import { createNowPlaying, followCoverAccent } from '#widget/lib/now-playing.ts';
import type { Builder } from '#widget/lib/props.ts';

interface Themed {
  theme: Record<string, unknown>;
}

const themed =
  (key: string) =>
  (props: Themed): string =>
    String(props.theme[key]);

const shown =
  (display: string) =>
  (props: { $hidden?: boolean }): string =>
    props.$hidden ? 'none' : display;

const equalize = keyframes`
  from { transform: scaleY(var(--lo, 0.3)); }
  to { transform: scaleY(var(--hi, 0.9)); }
`;

const swaying = css`
  animation: ${equalize} var(--d, 1s) ease-in-out var(--delay, 0s) infinite alternate;
`;

const meterBars = 9;

const Capsule = styled.a<{ $linked?: boolean }>`
  display: flex;
  align-items: center;
  gap: 12px;
  box-sizing: border-box;
  width: 100%;
  min-height: 56px;
  padding: 8px 16px 8px 8px;
  border-radius: var(--widget-radius, ${themed('radius')}px);
  background: var(--widget-bg, ${themed('background')});
  box-shadow: inset 0 0 0 1px ${themed('hairline')};
  color: var(--widget-text, ${themed('text')});
  font-family: var(--widget-font, ${themed('font')});
  text-decoration: none;
  cursor: ${(props) => (props.$linked ? 'pointer' : 'default')};

  &:focus-visible {
    outline: 2px solid var(--widget-accent, var(--_accent));
    outline-offset: 2px;
  }
`;

const Disc = styled.div<{ $hidden?: boolean }>`
  display: ${shown('block')};
  flex: none;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  box-shadow: 0 0 0 1px ${themed('hairline')};
  background: ${themed('track')};
  overflow: hidden;
`;

const DiscImage = styled.img`
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
`;

const Words = styled.div`
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
`;

const Meter = styled.div<{ $hidden?: boolean }>`
  display: ${shown('flex')};
  align-items: flex-end;
  gap: 2px;
  flex: none;
  height: 22px;
`;

const MeterBar = styled.span<{ $playing?: boolean }>`
  width: 3px;
  height: 100%;
  border-radius: 99px;
  background: var(--widget-bars, var(--_bars));
  transform: scaleY(var(--lo, 0.3));
  transform-origin: bottom;
  ${(props) => props.$playing && swaying}

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

export const pillRadius = (explicit: boolean, radius: number): number => (explicit ? radius : 999);

export const buildPill: Builder = (host, attrs) => {
  const common = createCommon(host, attrs, { radius: pillRadius });
  const { options, palette, ready, theme } = common;
  const { state, track } = createNowPlaying(attrs, options, ready);
  followCoverAccent(common.accent, options, track);

  // computed, read by `$` props (a styled element takes a value or a signal, not a function) or
  // by more than one place. Where only one child or attribute reads a value, it is a function in
  // the markup (M05, section 7.5).
  const idle = computed(() => state.value === 'idle');
  const playing = computed(() => state.value === 'playing');
  const href = computed(() => (options.value.link ? (track.value?.url ?? '') : ''), Object.is);
  const linked = computed(() => href.value !== '', Object.is);
  // Object.is: `track` is a new object on every poll; an equal address must not reset `src`
  const coverUrl = computed(() => track.value?.coverUrl ?? '', Object.is);
  const trackId = computed(() => track.value?.id ?? null, Object.is);
  const title = computed(
    () => (idle.value ? texts[options.value.lang].idle : (track.value?.title ?? '')),
    Object.is,
  );
  const artist = computed(() => track.value?.artists.join(', ') ?? '', Object.is);
  const timings = computed(() => barTimings(trackId.value ?? '', meterBars));

  const capsule = Capsule(
    {
      'data-part': 'card',
      'data-state': state,
      $linked: linked,
      href,
      target: '_blank',
      rel: 'noopener noreferrer',
      // the colors that follow the cover are custom properties: a style text per color would add
      // a rule to the shadow root for every track (D10, P02)
      style: () => ({ '--_accent': palette.value.accent, '--_bars': palette.value.bars }),
      onclick: (event) => {
        if (!href.peek()) {
          event.preventDefault();
        }
      },
    },
    Disc(
      { 'data-part': 'cover', $hidden: hiddenWhenIdle(idle, options, 'cover') },
      DiscImage({ alt: '', src: coverUrl }),
    ),
    Words(
      Line(
        { 'data-part': 'title', $size: 14, $strong: true, $hidden: hides(options, 'title') },
        title,
      ),
      Line(
        {
          'data-part': 'artist',
          $size: 12,
          $tone: 'muted',
          $hidden: hiddenWhenIdle(idle, options, 'artist'),
        },
        artist,
      ),
    ),
    Meter(
      { 'data-part': 'equalizer', $hidden: hiddenWhenIdle(idle, options, 'equalizer') },
      // the bars never change in number, so they stay a plain array (section 7.5)
      Array.from({ length: meterBars }, (_, index) =>
        MeterBar({ $playing: playing, style: () => timingStyle(timings.value.at(index)) }),
      ),
    ),
    Logo({ 'data-part': 'logo', $hidden: hides(options, 'logo'), html: logoMarkup }),
  );

  return ThemeProvider({ theme }, capsule);
};
