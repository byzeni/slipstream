/** Back presses closer together than this are one wish: a slow TV hands them over in a burst. */
const BURST_MS = 1000;

/** What Back does on Home: open the menu, nothing, or leave the app. */
export type HomeBack = "menu" | "ignore" | "leave";

/**
 * Back on Home opens the menu first and leaves the app only from there, and never on the tail of
 * a burst of presses, so impatient Backs don't close the app.
 */
export const homeBack = (input: {
  readonly menuOpen: boolean;
  readonly now: number;
  /** When Back was last pressed on Home, or the menu showed; undefined before the first. */
  readonly last: number | undefined;
}): HomeBack => {
  if (!input.menuOpen) return "menu";
  return input.last !== undefined && input.now - input.last < BURST_MS ? "ignore" : "leave";
};
