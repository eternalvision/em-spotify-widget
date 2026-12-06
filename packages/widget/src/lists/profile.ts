import { parseProfile } from '@em-spotify/shared/parse';
import { listTexts } from '@em-spotify/shared/texts';
import { computed, styled, ThemeProvider } from 'ecmact';
import { logoMarkup } from '#widget/card/logo.ts';
import { createCommon, hides, whileConnected } from '#widget/lib/common.ts';
import { createLive } from '#widget/lib/live.ts';
import { type Builder, endpointOf } from '#widget/lib/props.ts';
import { Body, Mark, Message, Panel, Text, Thumb, ThumbImage } from '#widget/lists/parts.ts';

const Identity = styled.a<{ $linked?: boolean }>`
  display: flex;
  align-items: center;
  gap: 16px;
  color: inherit;
  text-decoration: none;
  cursor: ${(props) => (props.$linked ? 'pointer' : 'default')};
`;

const compact = new Intl.NumberFormat(undefined, { notation: 'compact' });

export const buildProfile: Builder = (host, attrs) => {
  const { options, ready, theme } = createCommon(host, attrs);
  const live = createLive(parseProfile, ready);
  whileConnected(() =>
    live.start({
      endpoint: () => endpointOf(attrs.peek('api'), '/api/profile'),
      interval: () => options.peek().refresh,
    }),
  );
  const { data: profile, failed } = live;

  // computed, read by `$` props (a styled element takes a value or a signal, not a function) or
  // by more than one place. Where only one child or attribute reads a value, it is a function in
  // the markup (M05, section 7.5).
  const texts = computed(() => listTexts[options.value.lang], Object.is);

  const panel = Panel(
    { 'data-part': 'panel' },
    Identity(
      {
        'data-part': 'row',
        $linked: computed(() => options.value.link && profile.value !== null),
        href: () => (options.value.link ? (profile.value?.url ?? '') : ''),
        target: '_blank',
        rel: 'noopener noreferrer',
        onclick: (event) => {
          if (!options.peek().link) {
            event.preventDefault();
          }
        },
      },
      Thumb(
        { 'data-part': 'cover', $hidden: hides(options, 'cover'), $round: true, $size: 76 },
        ThumbImage({ alt: '', src: () => profile.value?.imageUrl ?? '' }),
      ),
      Body(
        Text({ 'data-part': 'title', $size: 22, $strong: true }, () => profile.value?.name ?? ''),
        Text(
          { 'data-part': 'subtitle', $tone: 'muted', $size: 14, $hidden: hides(options, 'artist') },
          () =>
            profile.value
              ? `${compact.format(profile.value.followers)} ${texts.value.followers}`
              : '',
        ),
      ),
      Mark({ 'data-part': 'logo', $hidden: hides(options, 'logo'), html: logoMarkup }),
    ),
    Message({ 'data-part': 'message' }, () =>
      profile.value === null && failed.value ? texts.value.unavailable : '',
    ),
  );

  return ThemeProvider({ theme }, panel);
};
