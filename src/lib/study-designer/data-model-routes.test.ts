import { describe, expect, it } from "vitest";
import { dataModelHref, modelParamOf, resolveDataModel } from "./data-model-routes";
import type { SchemaPresetSaved } from "./types";

const model = (id: string) => ({ id, label: id }) as SchemaPresetSaved;
const A = model("1a2b3c4d-0000-4000-8000-000000000001");
const B = model("1a2b3c4d-1111-4000-8000-000000000002");
const C = model("9f8e7d6c-0000-4000-8000-000000000003");
const OLD = model("m-old");

describe("data model page addresses", () => {
  it("reads the model from ?model=, the list otherwise", () => {
    expect(modelParamOf("/data-models?model=9f8e7d6c")).toBe("9f8e7d6c");
    expect(modelParamOf("/en/data-models?tab=catalog&model=m-old")).toBe("m-old");
    expect(modelParamOf("/data-models")).toBeNull();
    expect(modelParamOf("/data-models?tab=catalog")).toBeNull();
    expect(modelParamOf("/data-models?model=")).toBeNull();
    expect(modelParamOf("")).toBeNull();
  });

  it("names a model by the shortest unique prefix of its id, and a readable id as it is", () => {
    expect(dataModelHref("/data-models", C, [A, B, C])).toBe("/data-models?model=9f8e7d6c");
    expect(dataModelHref("/en/data-models", A, [A, B, C])).toBe("/en/data-models?model=1a2b3c4d-0");
    expect(dataModelHref("/data-models", OLD, [OLD])).toBe("/data-models?model=m-old");
  });

  it("finds the model an address names, and none when it is gone or ambiguous", () => {
    const models = [A, B, C, OLD];
    for (const m of models) expect(resolveDataModel(models, modelParamOf(dataModelHref("/data-models", m, models)))).toBe(m);
    expect(resolveDataModel(models, A.id)).toBe(A);
    expect(resolveDataModel(models, "1a2b3c4d")).toBeUndefined();
    expect(resolveDataModel(models, "deadbeef")).toBeUndefined();
    expect(resolveDataModel(models, null)).toBeUndefined();
  });
});
