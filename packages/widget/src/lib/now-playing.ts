import type { CardOptions } from '@em-spotify/shared/options';
import { parseNowPlaying } from '@em-spotify/shared/parse';
import type { PlaybackState, Track } from '@em-spotify/shared/types';
import { computed, effect, type ReadonlySignal, type Signal } from 'ecmact';
import { accentSource, coverAccent } from '#widget/lib/cover-color.ts';
import { whileConnected } from '#widget/lib/common.ts';
import { createPlayer } from '#widget/lib/player.ts';
import { startPolling } from '#widget/lib/poller.ts';
import { type Attrs, endpointOf } from '#widget/lib/props.ts';

/**
 * The state of a now playing widget. Call it at the top level of a builder: it starts the poller
 * with `whileConnected`, and the poller stops when the widget leaves and never restarts.
 */
export const createNowPlaying = (
  attrs: Attrs,
  options: ReadonlySignal<CardOptions>,
  ready: Signal<boolean>,
) => {
  const player = createPlayer();
  // computed: both are read by several parts of a widget (M05, section 7.5); `state` has an
  // equality function so a poll with the same state tells nobody
  const state = computed<PlaybackState>(() => player.snapshot?.data.state ?? 'idle', Object.is);
  const track = computed(() => player.snapshot?.data.track ?? null);
  whileConnected(() =>
    startPolling({
      endpoint: () => endpointOf(attrs.peek('api'), '/api/now-playing'),
      interval: () => options.peek().refresh,
      parse: parseNowPlaying,
      onData: (data) => {
        player.receive({ data, receivedAt: performance.now() });
        ready.value = true;
      },
      onError: () => {
        ready.value = true;
      },
    }),
  );
  return { player, state, track };
};

/**
 * Keeps `accent` in step with the cover of the track while `cover-colors` is on (V09, D8, D14).
 * Call it only at the top level of a builder: the effect it creates stops with the widget, and
 * the cover that is being read is ignored from then on.
 *
 * @param accent - The signal that receives the color, or `null`.
 * @param options - The options of the widget.
 * @param track - The track that is playing.
 */
export const followCoverAccent = (
  accent: Signal<string | null>,
  options: ReadonlySignal<CardOptions>,
  track: ReadonlySignal<Pick<Track, 'thumbUrl' | 'coverUrl'> | null>,
): void => {
  // computed with Object.is: an effect reads it, and a poll that brings the same address does not
  // run the effect again (a computed without an equality function tells its readers every time)
  const source = computed(
    () => (options.value.coverColors ? accentSource(track.value) : null),
    Object.is,
  );
  effect(() => {
    const url = source.value;
    if (!url) {
      accent.value = null;
      return;
    }
    let current = true;
    void coverAccent(url).then((color) => {
      if (current) {
        accent.value = color;
      }
    });
    return () => {
      current = false;
    };
  });
};
