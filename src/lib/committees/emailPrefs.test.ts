import { describe, expect, it } from "vitest";
import {
  DEFAULT_EMAIL_PREFS,
  EMAIL_PREFS_PATH,
  filterByPrefs,
  prefsFromRow,
  wantsEmail,
  withPrefsFooter,
  type EmailPrefsRow,
} from "./emailPrefs";

const row = (user_id: string, instant_emails: boolean, daily_digest: boolean): EmailPrefsRow => ({
  user_id,
  instant_emails,
  daily_digest,
});

describe("e-posta tercihleri", () => {
  it("satır yoksa ikisi de açık", () => {
    expect(prefsFromRow(null)).toEqual({ instant: true, digest: true });
    expect(wantsEmail(undefined, "instant")).toBe(true);
    expect(wantsEmail(undefined, "digest")).toBe(true);
  });

  it("varsayılan nesne değiştirilemez kopyayla döner", () => {
    const p = prefsFromRow(undefined);
    p.instant = false;
    expect(DEFAULT_EMAIL_PREFS.instant).toBe(true);
  });

  it("anlık ve özet ayrı ayrı süzülür", () => {
    const rows = [row("a", false, true), row("b", true, false)];
    expect(filterByPrefs(["a", "b", "c"], rows, "instant")).toEqual(["b", "c"]);
    expect(filterByPrefs(["a", "b", "c"], rows, "digest")).toEqual(["a", "c"]);
  });

  it("tekrarları atar, sırayı korur", () => {
    expect(filterByPrefs(["c", "a", "c"], [], "instant")).toEqual(["c", "a"]);
  });

  it("alt bilgi bağlantısı metnin sonuna eklenir", () => {
    const text = withPrefsFooter("Merhaba\n\n", "https://site.test" + EMAIL_PREFS_PATH);
    expect(text).toBe("Merhaba\nBu e-postaları kapatmak için: https://site.test/profile#e-posta-tercihleri");
  });
});
