import {
  type AttributeName,
  attributeNames,
  defaultOptions,
  hideableParts,
  languageNames,
  layoutNames,
  limits,
  parseOptions,
  rangeNames,
  themeNames,
} from '@em-spotify/shared/options';
import { resolvePalette } from '@em-spotify/shared/palette';
import { type WidgetName, widgetNames, widgetTags, widgetTitles } from '@em-spotify/shared/widgets';
import { computed, mount, signal, tags } from 'ecmact';
import { Button } from '#widget/configurator/controls/button.ts';
import { ColorField } from '#widget/configurator/controls/color-field.ts';
import { Select } from '#widget/configurator/controls/select.ts';
import { Slider } from '#widget/configurator/controls/slider.ts';
import { Tabs } from '#widget/configurator/controls/tabs.ts';
import { TextBox } from '#widget/configurator/controls/text-box.ts';
import { Chip, Switch } from '#widget/configurator/controls/toggle.ts';
import {
  Canvas,
  Caption,
  Chips,
  Code,
  CodeCard,
  CodeHead,
  Header,
  Labeled,
  Lead,
  Only,
  Page,
  Pair,
  Pane,
  Panel,
  Rail,
  Shell,
  Stage,
  Title,
} from '#widget/configurator/parts.ts';
import {
  embedPath,
  iframeSnippet,
  imagePath,
  imageSnippet,
  relevant,
  scriptSnippet,
  shapeOf,
} from '#widget/configurator/snippets.ts';
import {
  flagOf,
  hiddenParts,
  numberOf,
  textOf,
  update,
  values,
  widget,
} from '#widget/configurator/state.ts';
import { frameHeight, partsFor, supports } from '#widget/configurator/support.ts';

const origin = location.origin;

// computed: the theme alone decides the fallback colors, so the colors are worked out again only
// when the theme changes and not on every edit of another option
const themeName = computed(() => values.value.theme ?? null, Object.is);

// computed: read by the fallback of every color field
const themeColors = computed(() =>
  resolvePalette(
    parseOptions((name) => (name === 'theme' ? themeName.value : null)),
    null,
  ),
);

// computed: the options of the current widget are read by the preview, the three snippets and
// the iframe and the image
const current = computed(() => relevant(widget.value, values.value));

// computed: a `$` prop of a styled element takes a value or a signal, not a function
const hiddenWhen = (test: () => boolean) => computed(test, Object.is);

const only = (name: AttributeName, node: Node) =>
  Only({ $hidden: hiddenWhen(() => !supports(widget.value, name)) }, node);

const labeled = (label: string, control: Node) => Labeled(Caption(label), control);

const selectOf = (name: AttributeName, label: string, items: readonly string[], fallback: string) =>
  only(
    name,
    labeled(
      label,
      Select({
        label,
        items,
        value: textOf(name, fallback),
        onChange: (next) => {
          update(name, next, fallback);
        },
      }),
    ),
  );

const colorOf = (
  name: AttributeName,
  label: string,
  pick: (palette: ReturnType<typeof themeColors.peek>) => string,
) =>
  only(
    name,
    labeled(
      label,
      ColorField({
        label,
        fallback: () => pick(themeColors.value).replace('#', ''),
        value: textOf(name),
        onChange: (next) => {
          update(name, next);
        },
      }),
    ),
  );

const sliderOf = (
  name: AttributeName,
  label: string,
  range: { min: number; max: number },
  fallback: number,
  step = 1,
) =>
  only(
    name,
    labeled(
      label,
      Slider({
        label,
        ...range,
        step,
        value: numberOf(name, fallback),
        onChange: (next) => {
          update(name, String(next), String(fallback));
        },
      }),
    ),
  );

const partChip = (part: (typeof hideableParts)[number]) =>
  Only(
    { $hidden: hiddenWhen(() => !partsFor(widget.value).includes(part)) },
    Chip({
      label: part,
      on: () => !(values.value.hide ?? '').split(',').includes(part),
      onToggle: () => {
        const rest = hiddenParts().filter((item) => item !== part);
        update('hide', (hiddenParts().includes(part) ? rest : [...rest, part]).join(','));
      },
    }),
  );

const switchOf = (name: AttributeName, label: string, fallback: boolean) =>
  only(
    name,
    Switch({
      label,
      on: flagOf(name, fallback),
      onToggle: () => {
        update(name, String(!flagOf(name, fallback)()), String(fallback));
      },
    }),
  );

const widgetItems = widgetNames.map((name) => widgetTitles[name]);

const widgetSelect = () =>
  labeled(
    'Widget',
    Select({
      label: 'Widget',
      items: widgetItems,
      value: () => widgetTitles[widget.value],
      onChange: (title) => {
        widget.value = widgetNames.find((name) => widgetTitles[name] === title) ?? 'now-playing';
      },
    }),
  );

const railTabs = [
  { id: 'look', label: 'Look' },
  { id: 'colors', label: 'Colors' },
  { id: 'size', label: 'Size' },
  { id: 'show', label: 'Show' },
] as const;

const rail = () => {
  const active = signal<string>('look');
  const panel = (id: string, ...children: Node[]) =>
    Panel({ $hidden: hiddenWhen(() => active.value !== id) }, ...children);
  return Rail(
    widgetSelect(),
    Tabs(railTabs, active),
    panel(
      'look',
      Pair(
        selectOf('theme', 'Theme', themeNames, defaultOptions.theme),
        selectOf('layout', 'Layout', layoutNames, defaultOptions.layout),
      ),
      Pair(
        selectOf('lang', 'Language', languageNames, defaultOptions.lang),
        selectOf('range', 'Period', rangeNames, defaultOptions.range),
      ),
      only(
        'font',
        labeled(
          'Font family',
          TextBox({
            label: 'Font family',
            placeholder: 'Georgia, serif',
            value: textOf('font'),
            onChange: (next) => {
              update('font', next.trim());
            },
          }),
        ),
      ),
    ),
    panel(
      'colors',
      Pair(
        colorOf('background', 'Background', (palette) => palette.background),
        colorOf('color', 'Text', (palette) => palette.text),
      ),
      Pair(
        colorOf('accent', 'Accent', (palette) => palette.accent),
        colorOf('bars', 'Waveform', (palette) => palette.bars),
      ),
      colorOf('progress', 'Progress', (palette) => palette.progress),
      switchOf('cover-colors', 'Take colors from the cover', defaultOptions.coverColors),
    ),
    panel(
      'size',
      sliderOf('radius', 'Corner radius', limits.radius, defaultOptions.radius),
      sliderOf('width', 'Width', limits.width, defaultOptions.width, 4),
      sliderOf('padding', 'Padding', limits.padding, defaultOptions.padding),
      sliderOf('gap', 'Space after the cover', limits.gap, defaultOptions.gap),
      sliderOf('count', 'Items', limits.count, defaultOptions.count),
      sliderOf('refresh', 'Refresh, seconds', limits.refresh, defaultOptions.refresh),
    ),
    panel(
      'show',
      Chips(hideableParts.map(partChip)),
      switchOf('cover-blur', 'Blur the cover behind', defaultOptions.coverBlur),
      switchOf('cover-bleed', 'Cover to the edges', defaultOptions.coverBleed),
      switchOf('link', 'Link to the track', defaultOptions.link),
    ),
  );
};

// the preview takes every attribute from the options of the current widget; an option that is
// not set gives `undefined`, which removes the attribute
const previewFor = (name: WidgetName) =>
  tags[widgetTags[name] as `${string}-${string}`](
    Object.fromEntries(
      attributeNames.map((attribute) => [attribute, () => current.value[attribute]]),
    ),
  );

// a reactive child: the element of the picked widget replaces the one before it
const widgetPane = () => Pane(() => previewFor(widget.value));

const iframePreview = () =>
  tags.iframe({
    title: 'Spotify',
    src: () => embedPath(widget.value, current.value),
    width: () => current.value.width ?? String(defaultOptions.width),
    height: () => String(frameHeight(widget.value, shapeOf(current.value))),
  });

const imagePreview = () =>
  tags.img({
    alt: 'Spotify',
    src: () => imagePath(widget.value, current.value),
  });

const tabs = [
  { id: 'widget', label: 'Script' },
  { id: 'iframe', label: 'Iframe' },
  { id: 'image', label: 'Image' },
] as const;

const stage = () => {
  const active = signal<string>('widget');
  const copied = signal(false);
  const snippet = (): string => {
    const options = current.value;
    if (active.value === 'iframe') {
      return iframeSnippet(origin, widget.value, options);
    }
    if (active.value === 'image') {
      return imageSnippet(origin, widget.value, options);
    }
    return scriptSnippet(origin, widget.value, options);
  };
  const hiddenUnless = (id: string) => hiddenWhen(() => active.value !== id);
  return Stage(
    Tabs(tabs, active),
    Canvas(
      Pane({ $hidden: hiddenUnless('widget') }, widgetPane()),
      Pane({ $hidden: hiddenUnless('iframe') }, iframePreview()),
      Pane({ $hidden: hiddenUnless('image') }, imagePreview()),
    ),
    CodeCard(
      CodeHead(
        () => tabs.find((tab) => tab.id === active.value)?.label ?? '',
        Button(
          () => (copied.value ? 'Copied' : 'Copy code'),
          () => {
            void navigator.clipboard.writeText(snippet());
            copied.value = true;
            setTimeout(() => {
              copied.value = false;
            }, 1600);
          },
        ),
      ),
      Code({ 'data-part': 'snippet' }, snippet),
    ),
  );
};

export const mountConfigurator = (selector: string): void => {
  mount(
    selector,
    Page(
      Shell(
        Header(
          Title('Spotify widgets'),
          Lead('Pick a widget and a look, then copy the code for your site.'),
        ),
        rail(),
        stage(),
      ),
    ),
  );
};
