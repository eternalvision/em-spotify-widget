export const spotifyHome = 'https://open.spotify.com/';

export const spotifyLink = (link: string | undefined): string | null => {
  const parsed = link ? URL.parse(link) : null;
  return parsed?.protocol === 'https:' && parsed.hostname === 'open.spotify.com'
    ? parsed.href
    : null;
};
