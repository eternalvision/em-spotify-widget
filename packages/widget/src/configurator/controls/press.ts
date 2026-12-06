import { effect, type ReadonlySignal } from 'ecmact';

/** The text `'true'` or `'false'` of a flag, for the `aria-*` attributes that follow a signal. */
export const flagText =
  (flag: ReadonlySignal<boolean>): (() => string) =>
  () =>
    String(flag.value);

export const pressable = (onPress: () => void) => ({
  tabindex: 0,
  onclick: () => {
    onPress();
  },
  onkeydown: (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onPress();
    }
  },
});

/**
 * Closes a popup on a `pointerdown` outside its root (D15). Call it when the control is built:
 * the effect follows `open`, holds the listener on `document` only while the popup is open and
 * removes it when the popup closes, so no listener is left while every control is closed.
 *
 * @param open - Whether the popup is open.
 * @param root - The element that counts as inside; read when the event arrives.
 * @param close - Closes the popup.
 */
export const closeOnOutside = (
  open: ReadonlySignal<boolean>,
  root: () => HTMLElement | undefined,
  close: () => void,
): void => {
  effect(() => {
    if (!open.value) {
      return undefined;
    }
    const listener = (event: Event): void => {
      const element = root();
      if (element && !event.composedPath().includes(element)) {
        close();
      }
    };
    document.addEventListener('pointerdown', listener, true);
    return () => {
      document.removeEventListener('pointerdown', listener, true);
    };
  });
};
