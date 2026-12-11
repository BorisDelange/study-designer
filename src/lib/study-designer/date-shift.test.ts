import { describe, expect, it } from "vitest";
import { shiftIsoDate, todayIso } from "./date-shift";

describe("shiftIsoDate", () => {
  it("moves by days across months and years", () => {
    expect(shiftIsoDate("2026-12-31", "day", 1)).toBe("2027-01-01");
    expect(shiftIsoDate("2026-03-01", "day", -1)).toBe("2026-02-28");
  });
  it("moves by months, keeping the day or taking the month's last", () => {
    expect(shiftIsoDate("2026-01-15", "month", 1)).toBe("2026-02-15");
    expect(shiftIsoDate("2026-01-31", "month", 1)).toBe("2026-02-28");
    expect(shiftIsoDate("2024-01-31", "month", 1)).toBe("2024-02-29");
    expect(shiftIsoDate("2026-01-10", "month", -1)).toBe("2025-12-10");
  });
  it("moves by years, 29 February becoming 28", () => {
    expect(shiftIsoDate("2024-02-29", "year", 1)).toBe("2025-02-28");
    expect(shiftIsoDate("2026-06-01", "year", -2)).toBe("2024-06-01");
  });
  it("starts from today when there is no date", () => {
    const now = new Date(2026, 11, 11);
    expect(shiftIsoDate("", "day", 1, now)).toBe("2026-12-12");
    expect(todayIso(now)).toBe("2026-12-11");
  });
});
