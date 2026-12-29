import { describe, expect, it } from "vitest";
import { EMPTY_DRAFT, type Draft } from "./model";
import { decodeDraft, encodeDraft, nextAttempt } from "./savedDraft";

const draft: Draft = { ...EMPTY_DRAFT, category: "land", title: "Sahə", amount: "45.000", districtId: 3, location: { lat: 40.1, lng: 47.2 } };

describe("saved draft", () => {
  it("comes back as it was", () => {
    const attempt = { id: "a", listing: "{}" };
    expect(decodeDraft(encodeDraft("u1", 4, draft, attempt), "u1")).toEqual({ step: 4, draft, attempt, photosLost: false });
  });

  it("reopens at the photo step when photos were lost", () => {
    const photos = [{ key: "k", name: "a.jpg", file: null, url: null }];
    const saved = decodeDraft(encodeDraft("u1", 4, { ...draft, photos }, null), "u1");
    expect(saved).toMatchObject({ step: 2, photosLost: true });
    expect(saved?.draft.photos).toEqual([]);
  });

  it("is not shown to another account", () => {
    expect(decodeDraft(encodeDraft("u1", 3, draft, null), "u2")).toBeNull();
  });

  it("survives broken or older data", () => {
    expect(decodeDraft(null, "u1")).toBeNull();
    expect(decodeDraft("{", "u1")).toBeNull();
    expect(decodeDraft('{"userId":"u1","draft":{"category":"other"}}', "u1")).toBeNull();
    const old = decodeDraft('{"userId":"u1","step":9,"draft":{"category":"service","title":5,"boundary":[1]}}', "u1");
    expect(old).toEqual({ step: 4, draft: { ...EMPTY_DRAFT, category: "service" }, attempt: null, photosLost: false });
  });
});

describe("nextAttempt", () => {
  it("keeps the id only for an unchanged listing", () => {
    const first = nextAttempt(null, "a", () => "1");
    expect(nextAttempt(first, "a", () => "2")).toBe(first);
    expect(nextAttempt(first, "b", () => "2")).toEqual({ id: "2", listing: "b" });
  });
});
