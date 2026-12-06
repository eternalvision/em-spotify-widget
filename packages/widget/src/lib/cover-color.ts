import { accentOfPixels } from '@em-spotify/shared/cover-color';
import type { Track } from '@em-spotify/shared/types';
import { tags } from 'ecmact';

const size = 16;

/**
 * The address the accent is read from: the small image of the track (D14), the cover when the
 * track has no small image, nothing when it has neither.
 *
 * @param track - The track, or `null`.
 * @returns The address, or `null`.
 */
export const accentSource = (track: Pick<Track, 'thumbUrl' | 'coverUrl'> | null): string | null =>
  [track?.thumbUrl, track?.coverUrl].find((url) => Boolean(url)) ?? null;

/**
 * Reads the accent of a cover. It always settles: with the color, or with `null` when the image
 * cannot be loaded, the canvas has no 2D context or the pixels cannot be read.
 *
 * @param url - The address of the image.
 * @returns The accent color, or `null`.
 */
export const coverAccent = (url: string): Promise<string | null> =>
  new Promise((resolve) => {
    const context = tags.canvas({ width: size, height: size }).getContext('2d');
    // `crossorigin` must come before `src`: the request mode is fixed when the source is set
    tags.img({
      crossorigin: 'anonymous',
      src: url,
      onerror: () => {
        resolve(null);
      },
      onload: (event) => {
        if (!context || !(event.target instanceof HTMLImageElement)) {
          resolve(null);
          return;
        }
        try {
          context.drawImage(event.target, 0, 0, size, size);
          resolve(accentOfPixels(context.getImageData(0, 0, size, size).data));
        } catch {
          resolve(null);
        }
      },
    });
  });
