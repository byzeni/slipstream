import { describe, expect, it } from "vitest";
import { homeBack } from "./home-back.ts";

describe("homeBack", () => {
  it("opens the menu first, then leaves", () => {
    expect(homeBack({ menuOpen: false, now: 5000, last: undefined })).toBe("menu");
    expect(homeBack({ menuOpen: true, now: 7000, last: 5000 })).toBe("leave");
    expect(homeBack({ menuOpen: true, now: 7000, last: undefined })).toBe("leave");
  });

  it("ignores the rest of a burst", () => {
    expect(homeBack({ menuOpen: true, now: 5300, last: 5000 })).toBe("ignore");
  });
});
