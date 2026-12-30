/** Lets a gamepad move between the buttons on a screen, by where they are and not by their order. */

const CONTROLS = 'button:not([disabled]), a[href]';

interface Point {
  readonly x: number;
  readonly y: number;
}

/** The nearest point in that direction, or -1. Going sideways off the line costs extra. */
export function nearest(from: Point, points: readonly Point[], dx: number, dy: number): number {
  let best = -1;
  let least = Infinity;
  points.forEach((point, i) => {
    const along = (point.x - from.x) * dx + (point.y - from.y) * dy;
    if (along < 4) return;
    const aside = Math.abs((point.x - from.x) * dy) + Math.abs((point.y - from.y) * dx);
    const cost = along + aside * 2.5;
    if (cost >= least) return;
    least = cost;
    best = i;
  });
  return best;
}

const middle = (element: Element): Point => {
  const box = element.getBoundingClientRect();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

export function moveFocus(within: HTMLElement, dx: number, dy: number): void {
  const controls = [...within.querySelectorAll<HTMLElement>(CONTROLS)].filter(
    (element) => element.offsetParent !== null,
  );
  const current = document.activeElement;
  const rest = controls.filter((element) => element !== current);
  if (!current || !within.contains(current)) return controls[0]?.focus({ preventScroll: true });
  rest[nearest(middle(current), rest.map(middle), dx, dy)]?.focus({ preventScroll: true });
}

/** Presses whatever has the focus. False when that is nothing, or a box to type in. */
export function pressFocused(within: HTMLElement): boolean {
  const current = document.activeElement;
  if (!(current instanceof HTMLButtonElement) || !within.contains(current)) return false;
  current.click();
  return true;
}
