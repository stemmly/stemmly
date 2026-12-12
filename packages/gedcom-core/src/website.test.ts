import { describe, expect, it } from "vitest";
import { exportWebsite } from "./website";
import { loadTestFile } from "./test-files";
import { livingPersons } from "./privacy";

describe("Website-Export", () => {
  it("nur Verstorbene, verlinkt, mit Index und Suche", () => {
    const { model } = loadTestFile("sonderfaelle.ged");
    const living = livingPersons(model);
    expect(living.size).toBeGreaterThan(0);
    const r = exportWebsite(model, { title: "Familie Brenner <Test>", sources: true, notes: true, now: new Date(2026, 11, 12) });
    expect(r.removedLiving).toBe(living.size);
    expect(r.persons).toBe(model.individuals.size - living.size);
    expect(r.html).toContain("<title>Familie Brenner &lt;Test&gt;</title>");
    expect(r.html).not.toContain("Sophie"); // lebend
    expect(r.html).toContain('id="p-I5"');
    expect(r.html).toMatch(/<b>Eltern:<\/b> <a href="#p-I7">Karl Seiler<\/a>/);
    expect(r.html).toContain("Evangelisches Kirchenbuch Lahr");
    expect(r.html).toContain("3. März 1690 (jul.)");
    expect(r.html).toContain("Stand 12.12.2026");
    expect(r.html).toContain('<h2 id="l-B">B</h2>');
  });
});
