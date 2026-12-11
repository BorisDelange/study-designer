import { describe, expect, it } from "vitest";
import {
  LINKR_TARGET_VERSION,
  canonicalSchemaMapping,
  compareVersions,
  isAppTooOld,
  minAppVersionFor,
  slugify,
  versionStamp,
  withProvenanceLast,
} from "./linkr-format";

describe("versions", () => {
  it("compares numerically, ignoring a suffix", () => {
    expect(compareVersions("2.10.0", "2.9.0")).toBe(1);
    expect(compareVersions("2.4.7", "2.4.7-beta")).toBe(0);
    expect(compareVersions("v2.4", "2.4.0")).toBe(0);
    expect(compareVersions("2.4.3", "2.4.7")).toBe(-1);
  });

  it("stamps the target version and each kind's minimum, capped at the writer's version", () => {
    expect(LINKR_TARGET_VERSION).toBe("2.4.7");
    expect(versionStamp("schema-preset")).toEqual({ appVersion: "2.4.7", minAppVersion: "2.4.3" });
    expect(versionStamp("project")).toEqual({ appVersion: "2.4.7", minAppVersion: "2.4.6" });
    expect(minAppVersionFor("project", "2.4.5")).toBe("2.4.5");
  });

  it("says when a tree needs a newer reader", () => {
    expect(isAppTooOld("2.5.0", "2.4.7")).toBe(true);
    expect(isAppTooOld("2.4.3", "2.4.7")).toBe(false);
    expect(isAppTooOld(undefined, "2.4.7")).toBe(false);
  });
});

describe("slugify", () => {
  it("follows Linkr's rule", () => {
    expect(slugify("Étude PILOTE — 2026")).toBe("etude-pilote-2026");
    expect(slugify("!!!")).toBe("export");
  });
});

describe("withProvenanceLast", () => {
  it("moves provenance after the entity's fields, in Linkr's order", () => {
    const out = withProvenanceLast({ version: "1", lineageId: "l", name: "n", createdAt: "c", config: {} });
    expect(Object.keys(out)).toEqual(["name", "config", "createdAt", "lineageId", "version"]);
  });
});

describe("canonicalSchemaMapping", () => {
  it("orders a v2 mapping's keys, relations and contract columns", () => {
    const out = canonicalSchemaMapping({
      events: [{ fields: { value_number: "e.v", patient_id: "e.p" }, from: { alias: "e", table: "m" }, label: "M" }],
      formatVersion: 2,
    });
    expect(JSON.stringify(out)).toBe(
      '{"formatVersion":2,"events":[{"label":"M","from":{"table":"m","alias":"e"},"fields":{"patient_id":"e.p","value_number":"e.v"}}]}',
    );
  });

  it("sorts a v1 mapping's event tables", () => {
    const out = canonicalSchemaMapping({ eventTables: { b: { table: "b" }, a: { dateColumn: "d", table: "a" } }, patientTable: {} });
    expect(JSON.stringify(out)).toBe('{"patientTable":{},"eventTables":{"a":{"table":"a","dateColumn":"d"},"b":{"table":"b"}}}');
  });
});
