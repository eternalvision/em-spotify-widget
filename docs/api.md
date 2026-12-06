# API

All paths are served by the Worker. Answers are JSON unless noted, every `/api/*` answer allows any origin (CORS), and only `GET` and `HEAD` are accepted (`405` otherwise). An unknown path answers `404 {"error":"not_found"}`; when Spotify cannot be reached the answer is `502 {"error":"unavailable"}`.

Times are milliseconds since the epoch (`fetchedAt`, `playedAt`) or milliseconds of music (`durationMs`, `progressMs`).

## Endpoints

| Path               | Query                             | Data                               | Cached for |
| ------------------ | --------------------------------- | ---------------------------------- | ---------- |
| `/api/now-playing` |                                   | what plays now                     | 4 s        |
| `/api/recent`      |                                   | the last 20 played tracks          | 30 s       |
| `/api/top-tracks`  | `range=short`, `medium` or `long` | up to 20 most played tracks        | 10 min     |
| `/api/top-artists` | `range=short`, `medium` or `long` | up to 20 most played artists       | 10 min     |
| `/api/queue`       |                                   | the current track and what is next | 5 s        |
| `/api/profile`     |                                   | the account                        | 10 min     |
| `/api/playlists`   |                                   | up to 20 public playlists          | 10 min     |
| `/embed`           | `widget` and any option           | a page with one widget (HTML)      | 60 s       |
| `/card.svg`        | `widget` and any option           | any widget as an image (SVG)       | no-cache   |
| `/open`            |                                   | a redirect to what plays now       | no-store   |

`range` is 4 weeks, 6 months or all time and defaults to `medium`. The widgets cut the lists to their `count`, so the Worker always asks Spotify for the maximum.

## Shapes

```ts
interface TrackSummary {
  id: string;
  title: string;
  artists: string[];
  album: string;
  coverUrl: string | null; // the largest cover
  thumbUrl: string | null; // the smallest cover, used for colors
  url: string;
  durationMs: number;
}

interface Track extends TrackSummary {
  progressMs: number;
}

// /api/now-playing
interface NowPlaying {
  state: 'playing' | 'paused' | 'idle';
  track: Track | null; // null when idle
  fetchedAt: number;
}

// /api/recent
interface Recent {
  items: { track: TrackSummary; playedAt: number }[];
  fetchedAt: number;
}

// /api/top-tracks
interface TopTracks {
  items: TrackSummary[];
  fetchedAt: number;
}

// /api/top-artists
interface TopArtists {
  items: {
    id: string;
    name: string;
    imageUrl: string | null;
    url: string;
    genres: string[];
    followers: number;
  }[];
  fetchedAt: number;
}

// /api/queue
interface Queue {
  current: TrackSummary | null;
  next: TrackSummary[];
  fetchedAt: number;
}

// /api/profile
interface Profile {
  id: string;
  name: string;
  imageUrl: string | null;
  url: string;
  followers: number;
  fetchedAt: number;
}

// /api/playlists (public playlists only)
interface Playlists {
  items: { id: string; name: string; imageUrl: string | null; url: string; tracks: number }[];
  fetchedAt: number;
}
```

The same types, with parsers that check a body before using it, live in `packages/shared` (`types.ts`, `parse.ts`).

## Notes

- **Episodes.** A podcast episode is shown like a track: the show is the artist and the publisher is the album.
- **Adverts.** Spotify sends no track while an advert plays, so the state is `idle`.
- **Progress.** A cached now playing answer is moved forward by its age before it is sent, so `progressMs` is right to within about a second.
- **Scopes.** The endpoints need `user-read-currently-playing`, `user-read-playback-state`, `user-read-recently-played`, `user-top-read`, `user-read-private` and `playlist-read-private`. Without a scope the matching endpoint answers `502`.
- **Mock mode.** With `MOCK=true` every `/api/*` endpoint answers with generated data and `/card.svg` draws it.

## `/embed`

`/embed?widget=<name>&<options>` returns a transparent page that loads `/widget.js` and shows one widget. `widget` is `now-playing` (the default), `vinyl`, `pill`, `recent`, `top-tracks`, `top-artists`, `queue`, `playlists` or `profile`. Only known options are copied to the element, and their values are escaped.

## `/open`

Answers `302` to the Spotify page of the track that plays now (playing or paused). When nothing plays, or Spotify does not answer, it goes to the Spotify profile, and failing that to `https://open.spotify.com/`. Only `https://open.spotify.com` addresses are followed. Wrap the image in it, so a click on the card opens the track that plays at the moment of the click (a picture in a README can show an older track):

```html
<a href="https://spotify-widget.example.com/open"
  ><img src="https://spotify-widget.example.com/card.svg" alt="Spotify"
/></a>
```

## `/card.svg`

Draws one widget as an image. `widget` is the same name as for `/embed` (`now-playing` by default, then `vinyl`, `pill`, `recent`, `top-tracks`, `top-artists`, `queue`, `playlists`, `profile`), and the other query parameters are the options of that widget (`theme`, `lang`, colors, `font`, `radius`, `width`, `padding`, `gap`, `hide`, `count`, `range` and, for the now playing card, `layout` as `vertical`, `horizontal` or `square`, `hide` including `wave-progress`, `cover-colors`, `cover-blur`, `cover-bleed`); see the options table in the [README](../README.md). The pill is fully round unless `radius` is given. A list or the profile that Spotify cannot give is drawn with the "not available" message instead of failing.

It does not poll, so an `<img>` shows the moment it was loaded; on the now playing card the bars, the listening bar and the elapsed time keep moving by themselves, and the vinyl keeps spinning. One picture of every widget is in the [README](../README.md#demo).
