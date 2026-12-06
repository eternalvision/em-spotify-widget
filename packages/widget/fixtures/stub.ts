import { type Answer, type Answers, frozenNow, frozenPerformance } from './scenarios.ts';

/**
 * Installed before `widget.js` loads (D9): a frozen clock, answers for the API, an answer for
 * `matchMedia` and every `Element.animate` call paused at time 0 and recorded.
 */

export interface RecordedAnimation {
  animation: Animation;
  target: Element;
}

export interface Stub {
  answers: Answers;
  calls: string[];
  animations: RecordedAnimation[];
  reducedMotion: boolean;
  set: (path: string, answer: Answer) => void;
}

declare global {
  interface Window {
    __stub?: Stub;
  }
}

const urlOf = (input: RequestInfo | URL): URL =>
  new URL(
    typeof input === 'string' ? input : input instanceof URL ? input.href : input.url,
    location.href,
  );

export const installStub = (answers: Answers, reducedMotion: boolean): Stub => {
  const stub: Stub = {
    answers: { ...answers },
    calls: [],
    animations: [],
    reducedMotion,
    set: (path, answer) => {
      stub.answers[path] = answer;
    },
  };
  window.__stub = stub;

  Date.now = () => frozenNow;
  performance.now = () => frozenPerformance;

  const realFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = urlOf(input);
    const answer = stub.answers[url.pathname];
    if (!url.pathname.startsWith('/api/') || !answer) {
      return realFetch(input, init);
    }
    stub.calls.push(url.pathname);
    return Promise.resolve(
      answer.body === undefined
        ? new Response('', { status: answer.status })
        : new Response(JSON.stringify(answer.body), {
            status: answer.status,
            headers: { 'content-type': 'application/json' },
          }),
    );
  };

  const realMatchMedia = window.matchMedia.bind(window);
  window.matchMedia = (query) => {
    const list = realMatchMedia(query);
    if (query.includes('prefers-reduced-motion')) {
      Object.defineProperty(list, 'matches', {
        value: query.includes('reduce') ? stub.reducedMotion : !stub.reducedMotion,
      });
    }
    return list;
  };

  const realAnimate = Object.getOwnPropertyDescriptor(Element.prototype, 'animate')
    ?.value as Element['animate'];
  Element.prototype.animate = function animate(this: Element, keyframes, options) {
    const animation = realAnimate.call(this, keyframes, options);
    animation.pause();
    animation.currentTime = 0;
    stub.animations.push({ animation, target: this });
    return animation;
  };

  return stub;
};
