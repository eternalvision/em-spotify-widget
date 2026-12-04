import { barTimings } from '@em-spotify/shared/equalizer';
import type { RowModel } from '@em-spotify/shared/lists';
import type { CardOptions } from '@em-spotify/shared/options';
import { type Palette, resolvePalette } from '@em-spotify/shared/palette';
import { listTexts, texts } from '@em-spotify/shared/texts';
import type { NowPlaying, Profile, Track } from '@em-spotify/shared/types';
import {
  type Frame,
  idleCard,
  lineBlock,
  logo,
  shows,
  stack,
  statusBlock,
  wrap,
} from '#worker/card/svg.ts';
import { escapeXml, fitText, textWidth } from '#worker/card/xml.ts';

const meterBars = 9;
const groove = '#171717';
const ink = '#0b0b0b';

const frameOf = (
  options: CardOptions,
  palette: Palette,
  data: NowPlaying | null,
  track: Track | null,
  cover: string | null,
): Frame =>
  ({
    options,
    palette,
    track,
    state: data?.state ?? 'idle',
    cover,
    left: options.padding,
    width: options.width - options.padding * 2,
  }) as Frame;

const polar = (cx: number, cy: number, radius: number, degrees: number): string => {
  const angle = (degrees * Math.PI) / 180;
  return `${(cx + radius * Math.sin(angle)).toFixed(2)} ${(cy - radius * Math.cos(angle)).toFixed(2)}`;
};

const sheenSteps = 9;

const wedge = (cx: number, cy: number, radius: number, from: number, to: number): string => {
  const step = (to - from) / sheenSteps;
  return Array.from({ length: sheenSteps }, (_, index) => {
    const start = from + index * step;
    const opacity = 0.09 * Math.sin((Math.PI * (index + 0.5)) / sheenSteps);
    return `<path d="M${cx} ${cy}L${polar(cx, cy, radius, start)}A${radius} ${radius} 0 0 1 ${polar(cx, cy, radius, start + step)}Z" fill="#fff" fill-opacity="${opacity.toFixed(3)}"/>`;
  }).join('');
};

const recordMarkup = (
  frame: Frame,
  size: number,
  cover: string | null,
  playing: boolean,
): string => {
  const { options, palette } = frame;
  const x = options.padding + size / 2;
  const y = options.padding + size / 2;
  const radius = size / 2;
  const label = size * 0.18;
  const rings = [];
  for (let at = label + 5; at < radius - 1; at += 3) {
    rings.push(
      `<circle cx="${x}" cy="${y}" r="${at.toFixed(1)}" fill="none" stroke="${groove}" stroke-width="1"/>`,
    );
  }
  const showCover = shows(options, 'cover') && cover !== null;
  const art = showCover
    ? `<image href="${cover}" x="${x - label}" y="${y - label}" width="${label * 2}" height="${label * 2}" clip-path="url(#label)" preserveAspectRatio="xMidYMid slice"/>`
    : '';
  const glow = `<filter id="vglow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="16"/></filter><circle cx="${x}" cy="${y + size * 0.07}" r="${(radius * 0.86).toFixed(1)}" fill="${palette.accent}" fill-opacity="0.3" filter="url(#vglow)"/>`;
  const disc = `<circle cx="${x}" cy="${y}" r="${radius}" fill="${ink}"/>${rings.join('')}${wedge(x, y, radius, 30, 120)}${wedge(x, y, radius, 210, 300)}<circle cx="${x}" cy="${y}" r="${label + 1.5}" fill="${ink}"/><clipPath id="label"><circle cx="${x}" cy="${y}" r="${label}"/></clipPath><circle cx="${x}" cy="${y}" r="${label}" fill="${palette.track}"/>${art}<circle cx="${x}" cy="${y}" r="${(size * 0.025).toFixed(2)}" fill="${palette.background}" stroke="${ink}" stroke-width="2"/>`;
  const ring = `<circle cx="${x}" cy="${y}" r="${radius - 0.5}" fill="none" stroke="${palette.hairline}"/>`;
  return `${glow}<g${playing ? ' class="rec"' : ''}>${disc}</g>${ring}`;
};

export const vinylCard = (
  options: CardOptions,
  data: NowPlaying,
  track: Track,
  cover: string | null,
  accent: string | null,
): string => {
  const palette = resolvePalette(options, accent);
  const { padding, gap, width } = options;
  const frame = frameOf(options, palette, data, track, cover);
  const size = width - padding * 2;
  const content = stack(
    [
      () => ({
        markup: recordMarkup(frame, size, cover, data.state === 'playing'),
        height: size + gap,
      }),
      (y) => statusBlock(frame, y),
      (y) =>
        shows(options, 'title')
          ? lineBlock(frame, y, track.title, 22, palette.text, 750, '-0.02em')
          : null,
      (y) =>
        shows(options, 'artist')
          ? lineBlock(frame, y, track.artists.join(', '), 15, palette.muted, 450, '0')
          : null,
    ],
    padding,
  );
  return wrap(frame, width, content.end - 4 + padding, content.markup);
};

export const vinylIdle = (options: CardOptions): string => idleCard(options);

const pillHeight = 56;
const discSize = 40;

const meterMarkup = (palette: Palette, track: Track, playing: boolean, right: number): string => {
  const left = right - (meterBars * 3 + (meterBars - 1) * 2);
  return barTimings(track.id, meterBars)
    .map((timing, index) => {
      const motion = playing
        ? `--d:${timing.duration.toFixed(2)}s;--delay:${timing.delay.toFixed(2)}s;--lo:${timing.low.toFixed(2)};--hi:${timing.high.toFixed(2)}`
        : `transform:scaleY(${timing.low.toFixed(2)});transform-box:fill-box;transform-origin:center bottom`;
      return `<rect class="${playing ? 'mb' : ''}" x="${(left + index * 5).toFixed(1)}" y="17" width="3" height="22" rx="1.5" fill="${palette.bars}" style="${motion}"/>`;
    })
    .join('');
};

export const pillCard = (
  options: CardOptions,
  data: NowPlaying,
  track: Track | null,
  cover: string | null,
  accent: string | null,
  explicitRadius: boolean,
): string => {
  const palette = resolvePalette(options, accent);
  const sized = {
    ...options,
    radius: explicitRadius ? Math.min(options.radius, pillHeight / 2) : pillHeight / 2,
  };
  const { width } = options;
  const idle = track === null || data.state === 'idle';
  const showDisc = !idle && shows(options, 'cover') && cover !== null;
  const textLeft = showDisc ? 8 + discSize + 12 : 8;
  const showLogo = shows(options, 'logo');
  const logoX = width - 16 - 18;
  const showMeter = !idle && shows(options, 'equalizer');
  const meterRight = showLogo ? logoX - 12 : width - 16;
  const meterLeft = meterRight - (meterBars * 3 + (meterBars - 1) * 2);
  const textRight = (showMeter ? meterLeft : showLogo ? logoX : width - 16) - 12;
  const frame = frameOf(sized, palette, data, track, cover);
  const disc = showDisc
    ? `<clipPath id="disc"><circle cx="28" cy="28" r="20"/></clipPath><circle cx="28" cy="28" r="20" fill="${palette.track}"/><image href="${cover}" x="8" y="8" width="40" height="40" clip-path="url(#disc)" preserveAspectRatio="xMidYMid slice"/><circle cx="28" cy="28" r="20.5" fill="none" stroke="${palette.hairline}"/>`
    : '';
  const showTitle = idle || shows(options, 'title');
  const showArtist = !idle && shows(options, 'artist');
  const title = idle ? texts[options.lang].idle : track.title;
  const titleY = showArtist ? 23.6 : 31.9;
  const titleText = showTitle
    ? `<text x="${textLeft}" y="${titleY}" font-size="14" font-weight="750" letter-spacing="-0.02em" fill="${palette.text}">${escapeXml(fitText(title, textRight - textLeft, 14, 750))}</text>`
    : '';
  const artistText = showArtist
    ? `<text x="${textLeft}" y="${showTitle ? 39.9 : 31.9}" font-size="12" fill="${palette.muted}">${escapeXml(fitText(track.artists.join(', '), textRight - textLeft, 12))}</text>`
    : '';
  const meter = showMeter ? meterMarkup(palette, track, data.state === 'playing', meterRight) : '';
  const mark = showLogo ? logo(palette, logoX, (pillHeight - 18) / 2) : '';
  return wrap(frame, width, pillHeight, `${disc}${titleText}${artistText}${meter}${mark}`);
};

export interface ListInput {
  heading: string;
  subheading: string;
  rows: readonly RowModel[];
  images: ReadonlyArray<string | null>;
  message: string;
}

const rowHeight = 58;
const thumbSize = 44;

const rowMarkup = (
  options: CardOptions,
  palette: Palette,
  model: RowModel,
  image: string | null,
  index: number,
  top: number,
): string => {
  const { padding, width } = options;
  const showRank = shows(options, 'meta') && model.rank !== null;
  const showThumb = shows(options, 'cover');
  const showSubtitle = shows(options, 'artist') && model.subtitle !== '';
  const showMeta = shows(options, 'meta') && model.meta !== '';
  const rank = showRank
    ? `<text x="${padding + 8}" y="${top + 28.5}" font-size="13" text-anchor="middle" fill="${palette.dim}" font-variant-numeric="tabular-nums">${model.rank}</text>`
    : '';
  const thumbX = padding + (showRank ? 28 : 0);
  const radius = model.round ? thumbSize / 2 : options.radius * 0.55;
  const thumb = showThumb
    ? `<clipPath id="t${index}"><rect x="${thumbX}" y="${top + 6}" width="${thumbSize}" height="${thumbSize}" rx="${radius}"/></clipPath><rect x="${thumbX}" y="${top + 6}" width="${thumbSize}" height="${thumbSize}" rx="${radius}" fill="${palette.track}"/>${image ? `<image href="${image}" x="${thumbX}" y="${top + 6}" width="${thumbSize}" height="${thumbSize}" clip-path="url(#t${index})" preserveAspectRatio="xMidYMid slice"/>` : ''}<rect x="${thumbX - 0.5}" y="${top + 5.5}" width="${thumbSize + 1}" height="${thumbSize + 1}" rx="${radius + 0.5}" fill="none" stroke="${palette.hairline}"/>`
    : '';
  const bodyX = showThumb ? thumbX + thumbSize + 12 : thumbX;
  const metaWidth = showMeta ? textWidth(model.meta, 12) + 12 : 0;
  const bodyWidth = width - padding - metaWidth - bodyX;
  const title = `<text x="${bodyX}" y="${top + (showSubtitle ? 24 : 33)}" font-size="14" font-weight="650" fill="${palette.text}">${escapeXml(fitText(model.title, bodyWidth, 14, 650))}</text>`;
  const subtitle = showSubtitle
    ? `<text x="${bodyX}" y="${top + 41}" font-size="13" fill="${palette.muted}">${escapeXml(fitText(model.subtitle, bodyWidth, 13))}</text>`
    : '';
  const meta = showMeta
    ? `<text x="${width - padding}" y="${top + 32}" font-size="12" text-anchor="end" fill="${palette.dim}" font-variant-numeric="tabular-nums">${escapeXml(model.meta)}</text>`
    : '';
  return `${rank}${thumb}${title}${subtitle}${meta}`;
};

export const listCard = (options: CardOptions, input: ListInput): string => {
  const palette = resolvePalette(options, null);
  const { padding, gap, width } = options;
  const frame = frameOf(options, palette, null, null, null);
  const showHeading = shows(options, 'heading');
  const showLogo = shows(options, 'logo');
  const mark = showLogo ? logo(palette, width - padding - 18, padding + 1) : '';
  const subWidth = input.subheading ? textWidth(input.subheading, 12) : 0;
  const sub = input.subheading
    ? `<text x="${width - padding - (showLogo ? 28 : 0)}" y="${padding + 14}" font-size="12" text-anchor="end" fill="${palette.dim}">${escapeXml(input.subheading)}</text>`
    : '';
  const headingRoom = width - padding * 2 - (showLogo ? 28 : 0) - (subWidth ? subWidth + 10 : 0);
  const heading = showHeading
    ? `<text x="${padding}" y="${padding + 15}" font-size="16" font-weight="750" letter-spacing="-0.01em" fill="${palette.text}">${escapeXml(fitText(input.heading, headingRoom, 16, 750))}</text>${sub}`
    : '';
  const logoOnly = !showHeading ? mark : '';
  const top = padding + (showHeading ? 20 + gap : 0);
  const rows = input.rows
    .map((model, index) =>
      rowMarkup(
        options,
        palette,
        model,
        input.images.at(index) ?? null,
        index,
        top + index * rowHeight,
      ),
    )
    .join('');
  const message =
    input.rows.length === 0
      ? `<text x="${width / 2}" y="${top + 29}" font-size="14" text-anchor="middle" fill="${palette.dim}">${escapeXml(fitText(input.message, width - padding * 2, 14))}</text>`
      : '';
  const body = input.rows.length === 0 ? 53 : input.rows.length * rowHeight - 2;
  const header = showHeading ? `${heading}${mark}` : logoOnly;
  return wrap(frame, width, top + body + padding, `${header}${rows}${message}`);
};

const compactOf = (value: number, lang: string): string =>
  new Intl.NumberFormat(lang, { notation: 'compact' }).format(value);

export const profileCard = (
  options: CardOptions,
  profile: Profile,
  image: string | null,
): string => {
  const palette = resolvePalette(options, null);
  const { padding, width } = options;
  const frame = frameOf(options, palette, null, null, null);
  const size = 76;
  const showCover = shows(options, 'cover');
  const showLogo = shows(options, 'logo');
  const showFollowers = shows(options, 'artist');
  const textX = padding + (showCover ? size + 16 : 0);
  const room = width - padding - (showLogo ? 28 : 0) - textX;
  const avatar = showCover
    ? `<clipPath id="avatar"><circle cx="${padding + size / 2}" cy="${padding + size / 2}" r="${size / 2}"/></clipPath><circle cx="${padding + size / 2}" cy="${padding + size / 2}" r="${size / 2}" fill="${palette.track}"/>${image ? `<image href="${image}" x="${padding}" y="${padding}" width="${size}" height="${size}" clip-path="url(#avatar)" preserveAspectRatio="xMidYMid slice"/>` : ''}<circle cx="${padding + size / 2}" cy="${padding + size / 2}" r="${size / 2 + 0.5}" fill="none" stroke="${palette.hairline}"/>`
    : '';
  const top = padding + 15.4;
  const name = `<text x="${textX}" y="${(top + (showFollowers ? 20 : 29)).toFixed(1)}" font-size="22" font-weight="750" fill="${palette.text}">${escapeXml(fitText(profile.name, room, 22, 750))}</text>`;
  const followers = showFollowers
    ? `<text x="${textX}" y="${(top + 41.4).toFixed(1)}" font-size="14" fill="${palette.muted}">${escapeXml(`${compactOf(profile.followers, options.lang)} ${listTexts[options.lang].followers}`)}</text>`
    : '';
  const mark = showLogo ? logo(palette, width - padding - 18, padding + (size - 18) / 2) : '';
  return wrap(frame, width, padding * 2 + size, `${avatar}${name}${followers}${mark}`);
};
