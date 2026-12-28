import { PROVIDER_LOGOS } from "@/components/models/providerLogos";
import catalog from "@/modules/models/data/catalog.json";
import registry from "@/modules/models/data/providers.json";

describe("provider marks", () => {
  it("draws every logo the registry names, and gives the others a monogram", () => {
    for (const { id, logo, monogram } of registry.providers) {
      expect([id, logo === null ? monogram : PROVIDER_LOGOS[logo]]).not.toEqual(
        [id, undefined],
      );
    }
  });

  it("knows every maker the catalogue names", () => {
    const ids = new Set(registry.providers.map(({ id }) => id));
    const makers = Object.values(catalog.models).map(
      ({ provider }) => provider,
    );
    expect(makers.filter((id) => id !== null && !ids.has(id))).toEqual([]);
  });
});
