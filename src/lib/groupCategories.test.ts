import { describe, expect, it } from "vitest";
import { categoryDetailField, classYearOptions, groupCategoryLabel } from "@/lib/groupCategories";

describe("categoryDetailField", () => {
  it("offers a closed list for city, industry and class year", () => {
    const city = categoryDetailField("city");
    expect(city?.kind).toBe("pick");
    expect(city?.kind === "pick" && city.options).toContain("İstanbul");

    const industry = categoryDetailField("industry");
    expect(industry?.kind === "pick" && industry.options).toContain("Hukuk");

    expect(categoryDetailField("class_year")?.kind).toBe("pick");
  });

  it("asks for free text for interest and nothing for other", () => {
    expect(categoryDetailField("interest")?.kind).toBe("text");
    expect(categoryDetailField("other")).toBeNull();
    expect(categoryDetailField("")).toBeNull();
  });
});

describe("classYearOptions", () => {
  it("lists 60 years, newest first", () => {
    const years = classYearOptions(new Date("2026-06-01"));
    expect(years).toHaveLength(60);
    expect(years[0]).toBe("2026");
    expect(years[59]).toBe("1967");
  });
});

describe("groupCategoryLabel", () => {
  it("joins the category and its detail", () => {
    expect(groupCategoryLabel("city", "İzmir")).toBe("Şehir · İzmir");
    expect(groupCategoryLabel("class_year", "2005")).toBe("Sınıf · 2005");
  });

  it("falls back to the category alone when there is no detail", () => {
    expect(groupCategoryLabel("industry", null)).toBe("Sektör");
    expect(groupCategoryLabel("industry", "  ")).toBe("Sektör");
    expect(groupCategoryLabel("unknown")).toBe("unknown");
  });
});
