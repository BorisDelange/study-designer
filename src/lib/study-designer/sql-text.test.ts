import { beforeAll, describe, expect, it } from "vitest";
import { loadModule, parseSync } from "libpg-query";
import {
  isSqlReservedWord,
  sqlComment,
  sqlDate,
  sqlIdent,
  sqlInt,
  sqlLineComment,
  sqlName,
  sqlNum,
  sqlString,
  sqlTable,
  uniqueSqlName,
} from "./sql-text";

const parses = (sql: string) => {
  try {
    return parseSync(sql).stmts?.length ?? 0;
  } catch {
    return -1;
  }
};

beforeAll(async () => {
  await loadModule();
});

describe("SQL text", () => {
  it("quotes an identifier, its quotes doubled", () => {
    expect(sqlIdent('Heart "rate"')).toBe('"Heart ""rate"""');
    expect(parses(`SELECT 1 AS ${sqlIdent('a"; DROP TABLE x; --')}`)).toBe(1);
  });

  it("writes a name bare only when PostgreSQL reads it so", () => {
    expect(sqlName("person_id")).toBe("person_id");
    expect(sqlName("order")).toBe('"order"');
    expect(sqlName("Value Col")).toBe('"Value Col"');
    expect(sqlTable("cdm.person")).toBe("cdm.person");
    expect(sqlTable("cdm.order")).toBe('cdm."order"');
    expect(sqlTable("a.b.c")).toBe('"a.b.c"');
  });

  it("knows the words PostgreSQL reserves", () => {
    for (const w of ["group", "order", "user", "table", "select", "union", "where", "window", "lateral"]) {
      expect(isSqlReservedWord(w)).toBe(true);
      expect(parses(`WITH ${w} AS (SELECT 1) SELECT * FROM ${w}`)).toBe(-1);
    }
    for (const w of ["value", "cohort", "age", "sex", "duration", "count", "first"]) {
      expect(isSqlReservedWord(w)).toBe(false);
      expect(parses(`WITH ${w} AS (SELECT 1) SELECT * FROM ${w}`)).toBe(1);
    }
  });

  it("keeps a comment's text from ending it", () => {
    const text = "a */ DROP TABLE x; /* b\nc -- d";
    expect(sqlComment(text)).toBe("a * / DROP TABLE x; / * b c -- d");
    expect(parses(`SELECT 1 /* ${sqlComment(text)} */`)).toBe(1);
    expect(sqlLineComment("a\nDROP TABLE x;\r\nb c")).toBe("a DROP TABLE x; b c");
    expect(parses(`SELECT 1 -- ${sqlLineComment("a\nDROP TABLE x;")}\n`)).toBe(1);
  });

  it("writes whole numbers, finite numbers and days that exist, nothing else", () => {
    expect(sqlInt("3027018")).toBe("3027018");
    expect(sqlInt(" 0042 ")).toBe("42");
    expect(sqlInt(-5)).toBe("-5");
    for (const bad of ["1e3", "12a", "1 OR 1=1", "", 1.5, Number.NaN, null, undefined]) expect(sqlInt(bad)).toBeNull();
    expect(sqlNum(1.5)).toBe("1.5");
    expect(sqlNum("7")).toBe("7");
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, "x", "", null]) expect(sqlNum(bad)).toBeNull();
    expect(sqlDate("2024-02-29")).toBe("DATE '2024-02-29'");
    for (const bad of ["2026-02-31", "2025-02-29", "2026-13-01", "2026-1-1", "2026-01-01'; --", 20260101]) expect(sqlDate(bad)).toBeNull();
  });

  it("writes a string literal, its quotes doubled", () => {
    expect(sqlString("O'Brien")).toBe("'O''Brien'");
    expect(parses(`SELECT ${sqlString("x'; DROP TABLE y; --")}`)).toBe(1);
  });

  it("makes names unique, never reserved, at most 63 characters", () => {
    const taken = new Set(["cohort"]);
    expect(uniqueSqlName("cohort", taken)).toBe("cohort_2");
    expect(uniqueSqlName("group", taken)).toBe("group_2");
    expect(uniqueSqlName("hr", taken)).toBe("hr");
    expect(uniqueSqlName("HR", taken)).toBe("HR_2");
    const long = "x".repeat(70);
    const first = uniqueSqlName(long, taken);
    const second = uniqueSqlName(long, taken);
    expect(first).toHaveLength(63);
    expect(second).toHaveLength(63);
    expect(second.endsWith("_2")).toBe(true);
  });
});
