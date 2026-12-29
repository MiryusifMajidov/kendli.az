import { describe, expect, it } from "vitest";
import { browseHref, parseFilters } from "./params";

describe("parseFilters", () => {
  it("reads three digits after a separator as thousands in prices", () => {
    const f = parseFilters({ category: "land", priceMin: "45.000", priceMax: "1 234 500", unitPriceMax: "45,50" });
    expect(f).toMatchObject({ priceMin: 45_000, priceMax: 1_234_500, unitPriceMax: 45.5 });
  });

  it("ignores prices that are not clear amounts or are above the limit", () => {
    const f = parseFilters({ priceMin: "12 34", priceMax: "10 000 001" });
    expect(f.priceMin).toBeUndefined();
    expect(f.priceMax).toBeUndefined();
  });

  it("keeps the separate parsing of areas", () => {
    expect(parseFilters({ category: "land", areaMinSot: "12,5", areaMaxSot: "45.000" })).toMatchObject({ areaMinSot: 12.5, areaMaxSot: undefined });
  });

  it("reads back the addresses it builds", () => {
    const f = parseFilters({ category: "market", priceMin: "1.250,50", sort: "unit_price_asc" });
    const url = new URL(browseHref(f), "https://example.test");
    expect(url.search).toBe("?category=market&priceMin=1250.5&sort=unit_price_asc");
    expect(parseFilters(url.searchParams)).toEqual(f);
  });
});
