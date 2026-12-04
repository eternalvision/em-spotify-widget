import {
  type ListSpec,
  playlistsSpec,
  queueSpec,
  recentSpec,
  topArtistsSpec,
  topTracksSpec,
} from '@em-spotify/shared/lists';
import type { CardOptions } from '@em-spotify/shared/options';
import { listTexts } from '@em-spotify/shared/texts';
import type { WidgetName } from '@em-spotify/shared/widgets';
import { coverAccent, coverDataUri } from '#worker/card/cover.ts';
import { renderCard } from '#worker/card/card.ts';
import { idleCard } from '#worker/card/svg.ts';
import {
  listCard,
  type ListInput,
  pillCard,
  profileCard,
  vinylCard,
} from '#worker/card/widgets.ts';
import { loadNowPlaying } from '#worker/spotify/now-playing.ts';
import {
  loadPlaylists,
  loadProfile,
  loadQueue,
  loadRecent,
  loadTopArtists,
  loadTopTracks,
} from '#worker/spotify/resources.ts';

export interface RenderContext {
  env: Env;
  ctx: ExecutionContext;
  explicitRadius: boolean;
}

const accentFor = (options: CardOptions, url: string | null): Promise<string | null> =>
  options.coverColors ? coverAccent(url) : Promise.resolve(null);

const nowPlayingWidget = async (
  widget: 'vinyl' | 'pill',
  options: CardOptions,
  context: RenderContext,
): Promise<string> => {
  const data = await loadNowPlaying(context.env, context.ctx);
  const { track } = data;
  if (data.state === 'idle' || !track) {
    return widget === 'pill'
      ? pillCard(options, data, null, null, null, context.explicitRadius)
      : idleCard(options);
  }
  const small = track.thumbUrl ?? track.coverUrl;
  const [cover, accent] = await Promise.all([
    options.hide.includes('cover')
      ? null
      : coverDataUri(widget === 'pill' ? small : track.coverUrl),
    accentFor(options, small),
  ]);
  return widget === 'pill'
    ? pillCard(options, data, track, cover, accent, context.explicitRadius)
    : vinylCard(options, data, track, cover, accent);
};

const listWidget = async <T>(
  options: CardOptions,
  spec: ListSpec<T>,
  load: () => Promise<T>,
): Promise<string> => {
  const texts = listTexts[options.lang];
  const base = { heading: spec.heading(texts), subheading: '' };
  let input: ListInput;
  try {
    const data = await load();
    const rows = spec.rows(data, options).slice(0, options.count);
    const images = options.hide.includes('cover')
      ? rows.map(() => null)
      : await Promise.all(rows.map((row) => coverDataUri(row.thumb ?? row.image)));
    input = {
      ...base,
      subheading: spec.subheading(texts, options),
      rows,
      images,
      message: texts.empty,
    };
  } catch {
    input = { ...base, rows: [], images: [], message: texts.unavailable };
  }
  return listCard(options, input);
};

export const renderWidget = async (
  widget: WidgetName,
  options: CardOptions,
  context: RenderContext,
  range: 'short' | 'medium' | 'long',
): Promise<string> => {
  const { env, ctx } = context;
  switch (widget) {
    case 'now-playing':
      return renderCard(options, await loadNowPlaying(env, ctx));
    case 'vinyl':
    case 'pill':
      return nowPlayingWidget(widget, options, context);
    case 'recent':
      return listWidget(options, recentSpec, () => loadRecent(env, ctx));
    case 'top-tracks':
      return listWidget(options, topTracksSpec, () => loadTopTracks(env, ctx, range));
    case 'top-artists':
      return listWidget(options, topArtistsSpec, () => loadTopArtists(env, ctx, range));
    case 'queue':
      return listWidget(options, queueSpec, () => loadQueue(env, ctx));
    case 'playlists':
      return listWidget(options, playlistsSpec, () => loadPlaylists(env, ctx));
    case 'profile': {
      const profile = await loadProfile(env, ctx);
      return profileCard(options, profile, await coverDataUri(profile.imageUrl));
    }
  }
};
