import { createStore } from 'ecmact';
import type { NowPlaying } from '@em-spotify/shared/types';

export interface Snapshot {
  data: NowPlaying;
  receivedAt: number;
}

export const createPlayer = () =>
  createStore({ snapshot: null as Snapshot | null }, (set) => ({
    receive: (snapshot: Snapshot): void => {
      set({ snapshot });
    },
  }));
