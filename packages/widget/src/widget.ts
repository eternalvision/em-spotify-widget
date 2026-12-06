import { widgetTags } from '@em-spotify/shared/widgets';
import { defineWidget } from 'ecmact';
import { buildCard } from '#widget/card/card.ts';
import { attributes, type Builder, createAttrs } from '#widget/lib/props.ts';
import { buildList } from '#widget/lists/list.ts';
import { buildProfile } from '#widget/lists/profile.ts';
import {
  playlistsSpec,
  queueSpec,
  recentSpec,
  topArtistsSpec,
  topTracksSpec,
} from '@em-spotify/shared/lists';
import { buildPill } from '#widget/pill/pill.ts';
import { buildVinyl } from '#widget/vinyl/vinyl.ts';

const define = (tag: string, build: Builder): void => {
  defineWidget(tag, ({ host, props }) => build(host, createAttrs(host, props)), { attributes });
};

define(widgetTags['now-playing'], buildCard);
define(widgetTags.vinyl, buildVinyl);
define(widgetTags.pill, buildPill);
define(widgetTags.recent, (host, attrs) => buildList(host, attrs, recentSpec));
define(widgetTags['top-tracks'], (host, attrs) => buildList(host, attrs, topTracksSpec));
define(widgetTags['top-artists'], (host, attrs) => buildList(host, attrs, topArtistsSpec));
define(widgetTags.queue, (host, attrs) => buildList(host, attrs, queueSpec));
define(widgetTags.playlists, (host, attrs) => buildList(host, attrs, playlistsSpec));
define(widgetTags.profile, buildProfile);
