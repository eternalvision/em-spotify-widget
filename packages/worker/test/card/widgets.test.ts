import { defaultOptions } from '@em-spotify/shared/options';
import { describe, expect, it } from 'vitest';
import { listCard, pillCard, profileCard, vinylCard } from '#worker/card/widgets.ts';
import worker from '#worker/index.ts';
import { mockProfile } from '#worker/spotify/mock-data.ts';
import { mockNowPlaying } from '#worker/spotify/mock.ts';

const playing = mockNowPlaying(60_000);
const track = playing.track!;
const env = { MOCK: 'true' } as unknown as Env;
const ctx = {
  waitUntil: () => undefined,
  passThroughOnException: () => undefined,
} as unknown as ExecutionContext;

const rows = [
  {
    key: 'a',
    title: 'First song',
    subtitle: 'First artist',
    meta: '3:21',
    image: null,
    thumb: null,
    url: '',
    round: false,
    rank: 1,
  },
  {
    key: 'b',
    title: 'Second song',
    subtitle: 'Second artist',
    meta: '4:02',
    image: null,
    thumb: null,
    url: '',
    round: false,
    rank: 2,
  },
];

describe('vinylCard', () => {
  it('spins the record while playing and stops on pause', () => {
    const spinning = vinylCard(defaultOptions, playing, track, null, null);
    expect(spinning).toContain('class="rec"');
    expect(spinning).toContain('Neon Skyline');
    const paused = vinylCard(defaultOptions, { ...playing, state: 'paused' }, track, null, null);
    expect(paused).not.toContain('class="rec"');
  });

  it('is as tall as the iframe snippet expects', () => {
    const svg = vinylCard(defaultOptions, playing, track, null, null);
    expect(svg).toMatch(/height="411"/);
  });
});

describe('pillCard', () => {
  it('draws one row with a nine bar meter', () => {
    const svg = pillCard(defaultOptions, playing, track, null, null, false);
    expect(svg).toContain('height="56"');
    expect(svg.match(/class="mb"/g)).toHaveLength(9);
  });

  it('shows the idle text when nothing plays', () => {
    const svg = pillCard(
      defaultOptions,
      { state: 'idle', track: null, fetchedAt: 0 },
      null,
      null,
      null,
      false,
    );
    expect(svg).toContain('Not playing');
    expect(svg).not.toContain('class="mb"');
  });
});

describe('listCard', () => {
  const input = { heading: 'Top tracks', subheading: 'All time', rows, images: [], message: 'x' };

  it('draws the heading and a row for each item', () => {
    const svg = listCard(defaultOptions, input);
    expect(svg).toContain('Top tracks');
    expect(svg).toContain('All time');
    expect(svg).toContain('First song');
    expect(svg).toContain('Second artist');
    expect(svg).toContain('4:02');
  });

  it('hides the parts it is told to hide', () => {
    const svg = listCard({ ...defaultOptions, hide: ['heading', 'artist', 'meta'] }, input);
    expect(svg).not.toContain('Top tracks');
    expect(svg).not.toContain('First artist');
    expect(svg).not.toContain('3:21');
  });

  it('shows the message when there is nothing to list', () => {
    const svg = listCard(defaultOptions, { ...input, rows: [], message: 'Nothing to show yet' });
    expect(svg).toContain('Nothing to show yet');
  });
});

describe('profileCard', () => {
  it('draws the name alone, centred beside the avatar', () => {
    const svg = profileCard(defaultOptions, mockProfile(0), null);
    expect(svg).toContain(mockProfile(0).name);
    expect(svg).not.toContain('followers');
    expect(svg.match(/<text /g)).toHaveLength(1);
    const y = (defaultOptions.padding + 15.4 + 29).toFixed(1);
    expect(svg).toContain(`y="${y}" font-size="22"`);
    expect(profileCard({ ...defaultOptions, hide: ['artist'] }, mockProfile(0), null)).toBe(svg);
  });
});

describe('/card.svg?widget=', () => {
  it('draws every widget in mock mode', async () => {
    const names = [
      'vinyl',
      'pill',
      'recent',
      'top-tracks',
      'top-artists',
      'queue',
      'playlists',
      'profile',
    ];
    for (const name of names) {
      const response = await worker.fetch(
        new Request(`https://widget.test/card.svg?widget=${name}`),
        env,
        ctx,
      );
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toContain('image/svg+xml');
      expect(await response.text()).toContain('<svg');
    }
  });
});
