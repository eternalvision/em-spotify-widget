import { afterEach, describe, expect, it, vi } from 'vitest';
import '#widget/widget.ts';
import { type Scenario, scenarios, tagOf } from '../fixtures/scenarios.ts';

/**
 * The embedder contract of the widgets (E07): the `data-part` values of every reference
 * scenario, in document order of the shadow root of the host, and the four `data-*` hooks of the card.
 * The snapshot is written once on 2.6.1 and must never be updated by the migration.
 */

const stubFetch = (scenario: Scenario) => {
  const fetchMock = vi.fn((input: unknown) => {
    const answer = scenario.answers[new URL(String(input), 'https://api.test').pathname];
    return Promise.resolve(
      answer?.body === undefined
        ? new Response('', { status: answer?.status ?? 404 })
        : new Response(JSON.stringify(answer.body), { status: answer.status }),
    );
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const hooksOf = (element: HTMLElement): Record<string, string | null> => {
  const card = (element.shadowRoot ?? element).querySelector('[data-part="card"]');
  return Object.fromEntries(
    ['data-state', 'data-layout', 'data-blur', 'data-bleed'].map((name) => [
      name,
      card?.getAttribute(name) ?? null,
    ]),
  );
};

const surveyOf = async (scenario: Scenario) => {
  stubFetch(scenario);
  const element = document.createElement(tagOf(scenario));
  element.setAttribute('api', 'https://api.test');
  Object.entries(scenario.attributes).forEach(([name, value]) => {
    element.setAttribute(name, value);
  });
  document.body.append(element);
  await vi.waitFor(
    () => {
      expect(element.style.opacity).toBe('1');
    },
    { timeout: 4000 },
  );
  await new Promise((resolve) => setTimeout(resolve, 20));
  const parts = [
    ...(element.shadowRoot ?? element).querySelectorAll<HTMLElement>('[data-part]'),
  ].map((part) => part.dataset.part ?? '');
  return scenario.widget === 'now-playing' ? { parts, hooks: hooksOf(element) } : { parts };
};

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe('data-part contract', () => {
  scenarios
    .filter((scenario) => scenario.contract)
    .forEach((scenario) => {
      it(`${scenario.id} <${tagOf(scenario)}>`, async () => {
        expect(await surveyOf(scenario)).toMatchSnapshot();
      });
    });
});
