import { describe, it, expect } from "vitest";
import { highlightText, type HomeHighlights } from "./homeHighlights";

const base: HomeHighlights = {
  new_products: 2,
  upcoming_events: 2,
  new_jobs: 0,
  new_media: 3,
  new_news: 1,
  new_testimonials: 0,
  new_groups: 4,
  mentor_count: 12,
  new_brands: 5,
};

describe("highlightText", () => {
  it("writes the sentences from the requirements", () => {
    expect(highlightText(base, "upcoming_events")).toBe("Önümüzdeki 1 ay içinde 2 etkinlik");
    expect(highlightText(base, "new_products")).toBe("2 yeni ürün eklendi");
    expect(highlightText(base, "new_media")).toBe("3 yeni görsel eklendi");
    expect(highlightText(base, "mentor_count")).toBe("12 mentor sizi bekliyor");
  });

  it("hides the line when the count is zero", () => {
    expect(highlightText(base, "new_jobs")).toBeNull();
    expect(highlightText(base, "new_testimonials")).toBeNull();
  });

  it("hides the line when data or key is missing", () => {
    expect(highlightText(null, "new_news")).toBeNull();
    expect(highlightText(base, undefined)).toBeNull();
    expect(highlightText({ ...base, new_news: NaN }, "new_news")).toBeNull();
  });
});
