/** Tracks the user's prefers-reduced-motion setting, including changes while the page is open. */
export interface MotionPreference {
  readonly reduced: boolean;
  onChange(cb: (reduced: boolean) => void): void;
}

export function motionPreference(win: Pick<Window, "matchMedia"> = window): MotionPreference {
  const mq = typeof win.matchMedia === "function" ? win.matchMedia("(prefers-reduced-motion: reduce)") : null;
  const listeners: ((reduced: boolean) => void)[] = [];
  mq?.addEventListener?.("change", () => {
    for (const cb of listeners) cb(mq.matches);
  });
  return {
    get reduced() {
      return mq?.matches ?? false;
    },
    onChange: (cb) => {
      listeners.push(cb);
    },
  };
}

/** Whether planet spin should be frozen: reduced motion is on and the clock runs fast enough for spin to strobe. */
export function shouldFreezeSpin(reduced: boolean, clock: { live: boolean; playing: boolean; rate: number }): boolean {
  return reduced && !clock.live && clock.playing && clock.rate > 1;
}

/**
 * Shortest gap in milliseconds between frames that only the clock asked for.
 * In live mode and up to 1 min/s nothing moves by a visible amount between
 * frames (Earth turns 0.25 degrees a second at 1 min/s), so two frames a
 * second are enough; camera moves and other input still draw at once.
 */
export function timeRedrawInterval(clock: { live: boolean; playing: boolean; rate: number }): number {
  return clock.live || (clock.playing && clock.rate <= 60) ? 500 : 0;
}
