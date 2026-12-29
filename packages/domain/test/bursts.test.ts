import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gatherBursts } from "../src/bursts.ts";

describe("gatherBursts", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("hands on the first at once and what follows together", () => {
    const flushed: (readonly number[])[] = [];
    const burst = gatherBursts<number>((items) => flushed.push(items), 500);
    burst.add(1);
    expect(flushed).toEqual([[1]]);
    burst.add(2);
    burst.add(3);
    vi.advanceTimersByTime(499);
    expect(flushed).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(flushed).toEqual([[1], [2, 3]]);

    // Still going on: gathered again. Quiet for a while: the next one goes at once.
    burst.add(4);
    expect(flushed).toHaveLength(2);
    vi.advanceTimersByTime(1000);
    burst.add(5);
    expect(flushed).toEqual([[1], [2, 3], [4], [5]]);
  });

  it("hands on nothing once stopped", () => {
    const flush = vi.fn<(items: readonly number[]) => void>();
    const burst = gatherBursts<number>(flush, 500);
    burst.add(1);
    burst.add(2);
    burst.stop();
    vi.advanceTimersByTime(1000);
    expect(flush).toHaveBeenCalledTimes(1);
  });
});
