import { driftedCopies } from "#ui/scripts/sync-brand-assets.mjs";

describe("brand files", () => {
  it("keeps the apps' public copies byte-identical to the library", () => {
    expect(driftedCopies()).toEqual([]);
  });
});
