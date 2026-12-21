import { describe, expect, it } from "vitest";
import { formatDuration, studyPeriod } from "./study-period";

const today = new Date(2026, 5, 15); // 15 June 2026, local time
const labels = { day: ["jour", "jours"], month: ["mois", "mois"], year: ["an", "ans"] } as const satisfies Parameters<typeof formatDuration>[1];

describe("studyPeriod", () => {
  it("needs both dates", () => {
    expect(studyPeriod("2026-01-01", "", today).state).toBe("empty");
  });
  it("reads a day that does not exist as no date", () => {
    expect(studyPeriod("2026-02-31", "2026-03-10", today).state).toBe("empty");
    expect(studyPeriod("2026-01-01", "2026-13-01", today).state).toBe("empty");
    expect(studyPeriod("2028-02-29", "2028-03-01", today)).toEqual({ state: "upcoming", days: 2 });
  });
  it("rejects an end before the start", () => {
    expect(studyPeriod("2026-03-01", "2026-02-01", today).state).toBe("invalid");
  });
  it("counts both ends", () => {
    expect(studyPeriod("2026-01-01", "2026-01-01", today)).toEqual({ state: "past", days: 1 });
  });
  it("tells an upcoming study", () => {
    expect(studyPeriod("2026-07-01", "2026-12-31", today).state).toBe("upcoming");
  });
  it("measures how far an ongoing study is", () => {
    const p = studyPeriod("2026-06-01", "2026-06-30", today);
    expect(p.state).toBe("ongoing");
    expect(p.progress).toBeCloseTo(15 / 30, 5);
  });
});

describe("formatDuration", () => {
  it("speaks in days, months, then years", () => {
    expect(formatDuration(1, labels)).toBe("1 jour");
    expect(formatDuration(45, labels)).toBe("45 jours");
    expect(formatDuration(365, labels)).toBe("12 mois");
    expect(formatDuration(365 * 2 + 190, labels)).toBe("2 ans 6 mois");
    expect(formatDuration(365 * 3 + 1, labels)).toBe("3 ans");
  });
});
