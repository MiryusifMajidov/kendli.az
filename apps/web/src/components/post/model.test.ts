import { describe, expect, it } from "vitest";
import { post } from "../../i18n/post";
import { buildPayload, EMPTY_DRAFT, livePrice, validateStep, type Draft, type ListingType } from "./model";

const s = post.az;
const types: ListingType[] = [
  { id: 1, category: "service", slug: "plough", nameAz: "Şum", nameRu: "Вспашка", isOther: false },
  { id: 2, category: "machinery", slug: "tractor", nameAz: "Traktor", nameRu: "Трактор", isOther: false },
];
const tractor: Draft = { ...EMPTY_DRAFT, category: "machinery", typeId: 2, title: "MTZ-82" };
const ploughing: Draft = { ...EMPTY_DRAFT, category: "service", typeId: 1, title: "Şum xidməti" };

describe("price of a listing", () => {
  it("takes a dot before three digits as thousands", () => {
    const d = { ...tractor, amount: "45.000" };
    expect(validateStep(3, d, s, types)).toEqual({});
    expect(buildPayload(d, types)).toMatchObject({ priceMode: "total", amountQ: 4_500_000, quantity: 1 });
  });

  it("refuses an amount that can be read two ways", () => {
    expect(validateStep(3, { ...tractor, amount: "45.0000" }, s, types).amount).toBe(s.errAmount);
  });

  it("lets a service go without an amount when the price is negotiable", () => {
    const d = { ...ploughing, negotiable: true };
    expect(validateStep(3, d, s, types)).toEqual({});
    expect(livePrice(d)).toBeNull();
    const payload = buildPayload(d, types);
    expect(payload).toMatchObject({ priceMode: "negotiable", unit: "sot" });
    expect(payload.amountQ).toBeUndefined();
    expect(payload.quantity).toBeUndefined();
  });

  it("ignores the negotiable switch outside services", () => {
    expect(validateStep(3, { ...tractor, negotiable: true }, s, types).amount).toBe(s.errAmount);
  });
});
