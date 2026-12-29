/** How long changes that follow one another are collected before the next reload. */
export const BURST_MS = 500;

/** Takes what a burst brings, one at a time; see {@link gatherBursts}. */
export interface Gatherer<A> {
  readonly add: (item: A) => void;
  /** Drops what was gathered and stops. */
  readonly stop: () => void;
}

/**
 * Hands items to `flush`: the first at once, and those that follow within `waitMs` together, as
 * often as the burst goes on. The server announces every recording on its own, and one new series
 * recording schedules dozens: reloading for each would send hundreds of requests for one click.
 */
export const gatherBursts = <A>(
  flush: (items: readonly A[]) => void,
  waitMs = BURST_MS,
): Gatherer<A> => {
  let gathered: A[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  const next = () => {
    timer = undefined;
    if (gathered.length === 0) return;
    const items = gathered;
    gathered = [];
    timer = setTimeout(next, waitMs);
    flush(items);
  };
  return {
    add: (item) => {
      gathered.push(item);
      if (timer === undefined) next();
    },
    stop: () => {
      clearTimeout(timer);
      timer = undefined;
      gathered = [];
    },
  };
};
