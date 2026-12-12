import { describe, expect, it } from "vitest";
import { serializeGedcom } from "./serializer";
import { loadTestFile } from "./test-files";

describe("Testdateien", () => {
  it.each(["sonderfaelle.ged", "integritaet.ged", "test.ged"])("%s: Round-Trip byte-identisch", (name) => {
    const { text, file } = loadTestFile(name);
    expect(serializeGedcom(file)).toBe(text);
  });

  it("sonderfaelle.ged enthält die erwarteten Datensätze", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    expect(model.individuals.size).toBe(16);
    expect(model.families.size).toBe(5);
    expect(model.sources.size).toBe(2);
  });
});
