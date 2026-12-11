import { describe, expect, it } from "vitest";
import {
  missingCompletenessLabels,
  onboardingStorageKey,
  shouldAutoOpenOnboarding,
} from "./onboarding";

describe("onboarding helpers", () => {
  it("builds a user-scoped localStorage key", () => {
    expect(onboardingStorageKey("abc-123")).toBe("eymeder:onboarding:v1:abc-123");
  });

  it("lists missing Turkish field labels accurately", () => {
    const missing = missingCompletenessLabels({
      full_name: "Deniz Yılmaz",
      graduation_year: 2014,
      phone: "05551234567",
      city: "İstanbul",
      profession: "",
      company: null,
      avatar_url: "   ",
    });
    expect(missing).toEqual(["Meslek", "Şirket / Kurum", "Profil Fotoğrafı"]);
  });

  it("returns empty missing list when all completeness fields are filled", () => {
    expect(
      missingCompletenessLabels({
        full_name: "Deniz Yılmaz",
        graduation_year: 2014,
        phone: "05551234567",
        city: "İstanbul",
        profession: "Mühendis",
        company: "EYMeder",
        avatar_url: "https://example.com/a.jpg",
      })
    ).toEqual([]);
  });

  it("auto-opens only for incomplete profiles that were not dismissed", () => {
    const sparse = { full_name: "Deniz", graduation_year: 2014 };
    const full = {
      full_name: "Deniz",
      graduation_year: 2014,
      phone: "1",
      city: "İstanbul",
      profession: "Mühendis",
      company: "X",
      avatar_url: "https://example.com/a.jpg",
    };

    expect(shouldAutoOpenOnboarding(null, false)).toBe(false);
    expect(shouldAutoOpenOnboarding(sparse, true)).toBe(false);
    expect(shouldAutoOpenOnboarding(sparse, false)).toBe(true);
    expect(shouldAutoOpenOnboarding(full, false)).toBe(false);
  });
});
