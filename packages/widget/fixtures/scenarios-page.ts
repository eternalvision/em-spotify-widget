import {
  collect,
  deepAll,
  firstPaintOf,
  imagesLoaded,
  nextFrame,
  roundNumbers,
  settleAnimations,
  textOf,
  widgetSelector,
} from './collector.ts';
import { applySheets, finish, loadScript, paramsOf, waitFor } from './page-support.ts';
import { playing, scenarios, tagOf } from './scenarios.ts';
import { installStub } from './stub.ts';

const params = paramsOf();
const scenario = scenarios.find((item) => item.id === params.scenario);

const partOf = (element: Element | null): string => {
  let node: Node | null = element;
  while (node) {
    if (node instanceof HTMLElement && node.dataset.part) {
      return node.dataset.part;
    }
    node = node.parentNode instanceof ShadowRoot ? node.parentNode.host : node.parentNode;
  }
  return '(none)';
};

const titleOf = (host: Element): string =>
  textOf(deepAll(host.shadowRoot ?? host, '[data-part="title"]').at(0) ?? host);

const settle = async (host: HTMLElement, calls: number): Promise<void> => {
  await waitFor(() => (window.__stub?.calls.length ?? 0) >= calls, 'the first answer');
  await waitFor(
    () => getComputedStyle(host).opacity === '1' && host.style.opacity === '1',
    'the fade-in of the host',
  );
  await waitFor(() => imagesLoaded(host.shadowRoot ?? host), 'the images');
  settleAnimations();
  await nextFrame();
  await nextFrame();
};

/** What 2.6.1 does with the rows of a list between two polls that return the same answer. */
const rowsBetweenPolls = async (host: HTMLElement): Promise<unknown> => {
  const marked = new Set<Element>();
  const scope = host.shadowRoot ?? host;
  const all = (): Element[] => [...deepAll(scope, '*')];
  all().forEach((element) => marked.add(element));
  const rowsBefore = deepAll(scope, '[data-part="row"]');
  const imagesBefore = deepAll(scope, 'img');
  const calls = window.__stub?.calls.length ?? 0;
  document.dispatchEvent(new Event('visibilitychange'));
  await waitFor(() => (window.__stub?.calls.length ?? 0) > calls, 'the second poll');
  await new Promise((resolve) => setTimeout(resolve, 400));
  const rowsAfter = deepAll(scope, '[data-part="row"]');
  const imagesAfter = deepAll(scope, 'img');
  return {
    scenario: params.scenario,
    build: params.build,
    rows: rowsAfter.length,
    rowsKept: rowsAfter.filter((row) => rowsBefore.includes(row)).length,
    images: imagesAfter.length,
    imagesKept: imagesAfter.filter((image) => imagesBefore.includes(image)).length,
    elementsBefore: marked.size,
    elementsKept: all().filter((element) => marked.has(element)).length,
  };
};

/** The track change of the card as a filmstrip at fixed animation times (V07). */
const trackChange = async (host: HTMLElement): Promise<void> => {
  const stub = window.__stub;
  if (!stub) {
    throw new Error('no stub');
  }
  const calls = stub.calls.length;
  stub.animations.length = 0;
  stub.answers = { ...stub.answers, ...playing(2) };
  document.dispatchEvent(new Event('visibilitychange'));
  await waitFor(() => stub.calls.length > calls, 'the second answer');
  await waitFor(() => titleOf(host) === 'Sample track 2', 'the new title');
  // the cover crossfade starts when the new image has loaded
  await new Promise((resolve) => setTimeout(resolve, 700));
  const frames = (time: number): unknown =>
    stub.animations.map(({ animation, target }, index) => {
      animation.pause();
      animation.currentTime = time;
      const style = getComputedStyle(target);
      const box = target.getBoundingClientRect();
      return {
        index,
        part: partOf(target),
        tag: target.localName,
        opacity: roundNumbers(style.opacity),
        transform: roundNumbers(style.transform),
        box: {
          x: Math.round(box.x * 1000) / 1000,
          y: Math.round(box.y * 1000) / 1000,
          width: Math.round(box.width * 1000) / 1000,
          height: Math.round(box.height * 1000) / 1000,
        },
      };
    });
  window.seekFilmstrip = (time) => ({ time, animated: frames(time) });
  window.__result = {
    scenario: params.scenario,
    build: params.build,
    motion: params.motion,
    animateCalls: stub.animations.length,
    parts: stub.animations.map(({ target }) => partOf(target)),
  };
  window.seekFilmstrip(0);
};

const run = async (): Promise<void> => {
  if (!scenario) {
    throw new Error(`unknown scenario ${params.scenario}`);
  }
  installStub(scenario.answers, params.motion === 'reduce');
  await applySheets(params.sheets);
  const host = document.createElement(tagOf(scenario));
  Object.entries(scenario.attributes).forEach(([name, value]) => {
    host.setAttribute(name, value);
  });
  Object.entries(scenario.style ?? {}).forEach(([name, value]) => {
    host.style.setProperty(name, value);
  });
  const stage = document.querySelector('#stage');
  const src = `/${params.build}/widget.js`;
  if (params.order === 'after') {
    stage?.append(host);
    await loadScript(src);
  } else {
    await loadScript(src);
    stage?.append(host);
  }
  const firstPaint = firstPaintOf(host);
  await settle(host, 1);
  if (params.mode === 'rows') {
    window.__result = await rowsBetweenPolls(host);
    return;
  }
  if (params.mode === 'change') {
    await trackChange(host);
    return;
  }
  window.__capture = collect({
    scenario: scenario.id,
    build: params.build,
    sheets: params.sheets,
    order: params.order,
    hash: params.hash,
    selector: widgetSelector,
    host,
    firstPaint,
  });
};

finish(run);
