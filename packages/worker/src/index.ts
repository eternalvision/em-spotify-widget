import { parseOptions, rangeNames } from '@em-spotify/shared/options';
import { widgetOf } from '@em-spotify/shared/widgets';
import { renderWidget } from '#worker/card/render.ts';
import { embedPage } from '#worker/embed.ts';
import { spotifyHome, spotifyLink } from '#worker/links.ts';
import { loadNowPlaying } from '#worker/spotify/now-playing.ts';
import {
  loadPlaylists,
  loadProfile,
  loadQueue,
  loadRecent,
  loadTopArtists,
  loadTopTracks,
  type Range,
} from '#worker/spotify/resources.ts';

const corsHeaders = { 'access-control-allow-origin': '*' };

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });

const logFailure = (error: unknown): void => {
  console.error(
    JSON.stringify({
      message: 'request failed',
      error: error instanceof Error ? error.message : 'unknown',
    }),
  );
};

const failure = (error: unknown): Response => {
  logFailure(error);
  return json({ error: 'unavailable' }, 502);
};

const rangeOf = (url: URL): Range => {
  const value = url.searchParams.get('range');
  return rangeNames.find((name) => name === value) ?? 'medium';
};

const apiRoute = async (url: URL, env: Env, ctx: ExecutionContext): Promise<Response> => {
  switch (url.pathname) {
    case '/api/now-playing':
      return json(await loadNowPlaying(env, ctx));
    case '/api/recent':
      return json(await loadRecent(env, ctx));
    case '/api/top-tracks':
      return json(await loadTopTracks(env, ctx, rangeOf(url)));
    case '/api/top-artists':
      return json(await loadTopArtists(env, ctx, rangeOf(url)));
    case '/api/queue':
      return json(await loadQueue(env, ctx));
    case '/api/profile':
      return json(await loadProfile(env, ctx));
    case '/api/playlists':
      return json(await loadPlaylists(env, ctx));
    default:
      return json({ error: 'not_found' }, 404);
  }
};

const cardRoute = async (url: URL, env: Env, ctx: ExecutionContext): Promise<Response> => {
  const options = parseOptions((name) => url.searchParams.get(name));
  const svg = await renderWidget(
    widgetOf(url.searchParams.get('widget')),
    options,
    { env, ctx, explicitRadius: url.searchParams.has('radius') },
    rangeOf(url),
  );
  return new Response(svg, {
    headers: {
      ...corsHeaders,
      'content-type': 'image/svg+xml; charset=utf-8',
      'cache-control': 'no-cache',
    },
  });
};

const redirect = (location: string): Response =>
  new Response(null, { status: 302, headers: { location, 'cache-control': 'no-store' } });

const openRoute = async (env: Env, ctx: ExecutionContext): Promise<Response> => {
  try {
    const playing = await loadNowPlaying(env, ctx);
    const track = spotifyLink(playing.track?.url);
    if (track) {
      return redirect(track);
    }
    return redirect(spotifyLink((await loadProfile(env, ctx)).url) ?? spotifyHome);
  } catch (error) {
    logFailure(error);
    return redirect(spotifyHome);
  }
};

const embedRoute = (url: URL): Response =>
  new Response(embedPage(url.searchParams), {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=60' },
  });

const route = async (request: Request, env: Env, ctx: ExecutionContext): Promise<Response> => {
  const url = new URL(request.url);
  if (url.pathname.startsWith('/api/')) {
    return apiRoute(url, env, ctx);
  }
  switch (url.pathname) {
    case '/card.svg':
      return cardRoute(url, env, ctx);
    case '/embed':
      return embedRoute(url);
    case '/open':
      return openRoute(env, ctx);
    default:
      return json({ error: 'not_found' }, 404);
  }
};

export default {
  async fetch(request, env, ctx): Promise<Response> {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return json({ error: 'method_not_allowed' }, 405);
    }
    try {
      return await route(request, env, ctx);
    } catch (error) {
      return failure(error);
    }
  },
} satisfies ExportedHandler<Env>;
