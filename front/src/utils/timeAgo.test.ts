// @vitest-environment node
//
// Temps relatiu de les marques de temps: segons, minuts, hores i dies.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { timeAgo } from "./timeAgo";

const NOW = new Date("2026-12-26T10:00:00.000Z").getTime();

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("timeAgo", () => {
  it("mostra segons, minuts, hores i dies segons el tram", () => {
    expect(timeAgo(NOW - 5_000)).toBe("fa 5s");
    expect(timeAgo(NOW - 59_000)).toBe("fa 59s");
    expect(timeAgo(NOW - 60_000)).toBe("fa 1 min");
    expect(timeAgo(NOW - 59 * 60_000)).toBe("fa 59 min");
    expect(timeAgo(NOW - 3_600_000)).toBe("fa 1 h");
    expect(timeAgo(NOW - 23 * 3_600_000)).toBe("fa 23 h");
    expect(timeAgo(NOW - 24 * 3_600_000)).toBe("fa 1 dies");
    expect(timeAgo(NOW - 3 * 24 * 3_600_000)).toBe("fa 3 dies");
  });
});
