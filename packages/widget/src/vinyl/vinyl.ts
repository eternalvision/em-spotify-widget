import { texts } from '@em-spotify/shared/texts';
import { computed, css, keyframes, styled, ThemeProvider } from 'ecmact';
import { logoMarkup } from '#widget/card/logo.ts';
import { Dot, LabelText, Line, Logo, Status } from '#widget/card/parts.ts';
import { createCommon, hiddenWhenIdle, hides } from '#widget/lib/common.ts';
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

const spin = keyframes`
  from { rotate: 0deg; }
  to { rotate: 360deg; }
`;

const spinning = css`
  animation: ${spin} 9s linear infinite;
`;

const Sleeve = styled.a<{ $linked?: boolean }>`
  display: grid;
  gap: ${themed('gap')}px;
  box-sizing: border-box;
  width: 100%;
  padding: ${themed('padding')}px;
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

const Record = styled.div<{ $state?: string; $hidden?: boolean }>`
  position: relative;
  display: ${shown('block')};
  width: 100%;
  aspect-ratio: 1;
  border-radius: 50%;
  background:
    conic-gradient(
      from 30deg,
      transparent 0deg,
      rgba(255, 255, 255, 0.09) 40deg,
      transparent 90deg,
      transparent 180deg,
      rgba(255, 255, 255, 0.09) 220deg,
      transparent 270deg
    ),
    repeating-radial-gradient(circle at center, #0b0b0b 0 2px, #171717 2px 3px);
  box-shadow:
    0 0 0 1px ${themed('hairline')},
    0 24px 40px -22px color-mix(in srgb, var(--widget-accent, var(--_accent)) 55%, transparent);
  ${(props) => props.$state !== 'idle' && spinning}
  animation-play-state: ${(props) => (props.$state === 'paused' ? 'paused' : 'running')};

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

const Label = styled.div<{ $hidden?: boolean }>`
  position: absolute;
  top: 50%;
  left: 50%;
  display: ${shown('block')};
  width: 36%;
  aspect-ratio: 1;
  margin: -18% 0 0 -18%;
  border-radius: 50%;
  background: ${themed('track')};
  box-shadow: 0 0 0 3px #0b0b0b;
  overflow: hidden;
`;

const LabelImage = styled.img`
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
`;

const Spindle = styled.div`
  position: absolute;
  top: 50%;
  left: 50%;
  width: 5%;
  aspect-ratio: 1;
  margin: -2.5% 0 0 -2.5%;
  border-radius: 50%;
  background: var(--widget-bg, ${themed('background')});
  box-shadow: 0 0 0 2px #0b0b0b;
`;

const Words = styled.div`
  display: grid;
  gap: 4px;
`;

export const buildVinyl: Builder = (host, attrs) => {
  const common = createCommon(host, attrs);
  const { options, palette, ready, theme } = common;
  const { state, track } = createNowPlaying(attrs, options, ready);
  followCoverAccent(common.accent, options, track);

  // computed, read by `$` props (a styled element takes a value or a signal, not a function) or
  // by more than one place. Where only one child or attribute reads a value, it is a function in
  // the markup (M05, section 7.5).
  const idle = computed(() => state.value === 'idle');
  const href = computed(() => (options.value.link ? (track.value?.url ?? '') : ''), Object.is);
  const linked = computed(() => href.value !== '', Object.is);
  // Object.is: `track` is a new object on every poll; an equal address must not reset `src`
  const coverUrl = computed(() => track.value?.coverUrl ?? '', Object.is);
  const title = computed(() => track.value?.title ?? '', Object.is);
  const artist = computed(() => track.value?.artists.join(', ') ?? '', Object.is);
  const labelTextHidden = computed(() => !idle.value && options.value.hide.includes('label'));

  const sleeve = Sleeve(
    {
      'data-part': 'card',
      'data-state': state,
      $linked: linked,
      href,
      target: '_blank',
      rel: 'noopener noreferrer',
      // the color that follows the cover is a custom property: a style text per color would add
      // a rule to the shadow root for every track (D10, P02)
      style: () => ({ '--_accent': palette.value.accent }),
      onclick: (event) => {
        if (!href.peek()) {
          event.preventDefault();
        }
      },
    },
    Record(
      { 'data-part': 'record', $state: state, $hidden: idle },
      Label(
        { 'data-part': 'cover', $hidden: hides(options, 'cover') },
        LabelImage({ alt: '', src: coverUrl }),
      ),
      Spindle(),
    ),
    Words(
      Status(
        { 'data-part': 'label', $idle: idle },
        Dot({ $state: state }),
        LabelText({ 'data-part': 'label-text', $hidden: labelTextHidden }, () => {
          const dictionary = texts[options.value.lang];
          return state.value === 'idle' ? dictionary.idle : dictionary[state.value];
        }),
        Logo({ 'data-part': 'logo', $hidden: hides(options, 'logo'), html: logoMarkup }),
      ),
      Line(
        {
          'data-part': 'title',
          $size: 22,
          $strong: true,
          $hidden: hiddenWhenIdle(idle, options, 'title'),
        },
        title,
      ),
      Line(
        {
          'data-part': 'artist',
          $size: 15,
          $tone: 'muted',
          $hidden: hiddenWhenIdle(idle, options, 'artist'),
        },
        artist,
      ),
    ),
  );

  return ThemeProvider({ theme }, sleeve);
};
