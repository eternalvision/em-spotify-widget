import { describe, expect, it } from 'vitest';
import { spotifyLink } from '#worker/links.ts';

describe('spotifyLink', () => {
  it('keeps https links to open.spotify.com', () => {
    expect(spotifyLink('https://open.spotify.com/track/abc')).toBe(
      'https://open.spotify.com/track/abc',
    );
  });

  it('drops links to other hosts, other protocols and broken values', () => {
    expect(spotifyLink('http://open.spotify.com/track/abc')).toBeNull();
    expect(spotifyLink('https://evil.com/track/abc')).toBeNull();
    expect(spotifyLink('https://open.spotify.com.evil.com/')).toBeNull();
    expect(spotifyLink('not a url')).toBeNull();
    expect(spotifyLink('')).toBeNull();
    expect(spotifyLink(undefined)).toBeNull();
  });

  it('returns the normalized address without control characters', () => {
    expect(spotifyLink('https://open.spotify.com/track/a\nb')).toBe(
      'https://open.spotify.com/track/ab',
    );
  });
});
