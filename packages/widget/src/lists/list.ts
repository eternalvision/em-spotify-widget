import { listTexts } from '@em-spotify/shared/texts';
import {
  type Child,
  computed,
  each,
  effect,
  type Signal,
  signal,
  ThemeProvider,
  untracked,
} from 'ecmact';
import { logoMarkup } from '#widget/card/logo.ts';
import { createCommon, hides } from '#widget/lib/common.ts';
import { createLive } from '#widget/lib/live.ts';
import { type Attrs, endpointOf } from '#widget/lib/props.ts';
import {
  Body,
  Heading,
  HeadingText,
  Mark,
  Message,
  Meta,
  Panel,
  Rank,
  Row,
  Rows,
  Subheading,
  Text,
  Thumb,
  ThumbImage,
} from '#widget/lists/parts.ts';
import type { ListSpec, RowModel } from '@em-spotify/shared/lists';

/**
 * One row of a list. The object is made when its key appears, stays while the key is in the list
 * and is dropped when the key leaves, so `each` keeps its nodes (D18). What can change for the
 * same key is a signal that is written in place.
 */
interface ListRow {
  key: string;
  url: string;
  title: Signal<string>;
  subtitle: Signal<string>;
  meta: Signal<string>;
  image: Signal<string | null>;
  round: Signal<boolean>;
  rank: Signal<number | null>;
}

const rowOf = (key: string, model: RowModel): ListRow => ({
  key,
  url: model.url,
  title: signal(model.title),
  subtitle: signal(model.subtitle),
  meta: signal(model.meta),
  image: signal(model.image),
  round: signal(model.round),
  rank: signal(model.rank),
});

/** Writes the fields of a model into the signals of its row; an equal value tells nobody. */
const refresh = (row: ListRow, model: RowModel): void => {
  row.title.value = model.title;
  row.subtitle.value = model.subtitle;
  row.meta.value = model.meta;
  row.image.value = model.image;
  row.round.value = model.round;
  row.rank.value = model.rank;
};

/**
 * Pairs each model with its key: its address and its number among the rows with that address, so a track
 * that is in the list twice has two keys, and no key holds text that changes with time (3.5).
 */
const keyed = (models: readonly RowModel[]): Array<[string, RowModel]> => {
  const seen = new Map<string, number>();
  return models.map((model) => {
    const number = (seen.get(model.url) ?? 0) + 1;
    seen.set(model.url, number);
    return [`${model.url}#${String(number)}`, model];
  });
};

export const buildList = <T>(host: HTMLElement, attrs: Attrs, spec: ListSpec<T>): Child => {
  const common = createCommon(host, attrs);
  const { options, theme } = common;
  const live = createLive(spec.parse, common.ready);

  // computed: read by the heading, the subheading and the message, and by `$` props elsewhere
  // (a styled element takes a value or a signal, not a function)
  const texts = computed(() => listTexts[options.value.lang], Object.is);
  const hideCover = hides(options, 'cover');
  const hideArtist = hides(options, 'artist');
  const hideMeta = hides(options, 'meta');
  // computed: a `$` prop takes a value or a signal; every row reads it
  const linked = computed(() => options.value.link, Object.is);
  // computed with Object.is: the effect that starts the poller reads it, and a change of
  // `count` or `hide` must not restart the poller (a plain computed tells its readers every time)
  const query = computed(
    () => new URLSearchParams(spec.query(options.value)).toString(),
    Object.is,
  );
  // computed: the effect that keeps the rows and the message read it
  const models = computed(() => {
    const data = live.data.value;
    return data ? spec.rows(data, options.value).slice(0, options.value.count) : [];
  });

  // the poller restarts when the query changes; it is created at the top level, so it is owned
  // by the widget and stops with it
  effect(() => {
    const search = query.value;
    live.data.value = null;
    return untracked(() =>
      live.start({
        endpoint: () => `${endpointOf(attrs.peek('api'), spec.path)}${search ? `?${search}` : ''}`,
        interval: () => options.peek().refresh,
      }),
    );
  });

  // one row object per key, for as long as the key is in the list (D18)
  const rows = signal<readonly ListRow[]>([]);
  let known = new Map<string, ListRow>();
  effect(() => {
    const next = new Map<string, ListRow>();
    const current = models.value;
    keyed(current).forEach(([key, model]) => {
      const row = known.get(key);
      if (row) {
        refresh(row, model);
      }
      next.set(key, row ?? rowOf(key, model));
    });
    known = next;
    rows.value = [...next.values()];
  });

  const renderRow = (row: ListRow) =>
    Row(
      {
        'data-part': 'row',
        $linked: linked,
        href: () => (options.value.link ? row.url : ''),
        target: '_blank',
        rel: 'noopener noreferrer',
        onclick: (event) => {
          if (!options.peek().link) {
            event.preventDefault();
          }
        },
      },
      Rank(
        {
          'data-part': 'rank',
          // computed: a `$` prop takes a value or a signal; one per row, it follows the rank
          $hidden: computed(() => hideMeta.value || row.rank.value === null, Object.is),
        },
        () => String(row.rank.value ?? ''),
      ),
      Thumb(
        { 'data-part': 'cover', $hidden: hideCover, $round: row.round },
        ThumbImage({ alt: '', src: () => row.image.value ?? '' }),
      ),
      Body(
        Text({ 'data-part': 'title', $strong: true }, () => row.title.value),
        Text(
          {
            'data-part': 'subtitle',
            $tone: 'muted',
            $size: 13,
            // computed: one per row, it follows the subtitle
            $hidden: computed(() => hideArtist.value || row.subtitle.value === '', Object.is),
          },
          () => row.subtitle.value,
        ),
      ),
      Meta(
        {
          'data-part': 'meta',
          // computed: one per row, it follows the meta text
          $hidden: computed(() => hideMeta.value || row.meta.value === '', Object.is),
        },
        () => row.meta.value,
      ),
    );

  const panel = Panel(
    { 'data-part': 'panel' },
    Heading(
      { 'data-part': 'heading', $hidden: hides(options, 'heading') },
      HeadingText({ 'data-part': 'heading-text' }, () => spec.heading(texts.value)),
      Subheading(() => spec.subheading(texts.value, options.value)),
      Mark({ 'data-part': 'logo', $hidden: hides(options, 'logo'), html: logoMarkup }),
    ),
    Rows({ 'data-part': 'rows' }, each(rows, renderRow, { by: (row) => row.key })),
    Message({ 'data-part': 'message' }, () => {
      if (live.data.value === null) {
        return live.failed.value ? texts.value.unavailable : '';
      }
      return models.value.length === 0 ? texts.value.empty : '';
    }),
  );

  return ThemeProvider({ theme }, panel);
};
