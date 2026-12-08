import { describe, expect, it } from "vitest";
import { TRAINING_CHAPTERS, chapterIndexAt, formatChapterTime } from "./trainingVideo";

describe("formatChapterTime", () => {
  it("formats minutes and zero-padded seconds", () => {
    expect(formatChapterTime(0)).toBe("0:00");
    expect(formatChapterTime(51)).toBe("0:51");
    expect(formatChapterTime(127)).toBe("2:07");
    expect(formatChapterTime(574.9)).toBe("9:34");
  });

  it("never goes negative", () => {
    expect(formatChapterTime(-3)).toBe("0:00");
  });
});

describe("chapterIndexAt", () => {
  it("returns the chapter the playhead is in", () => {
    expect(chapterIndexAt(0)).toBe(0);
    expect(chapterIndexAt(50.9)).toBe(0);
    expect(chapterIndexAt(51)).toBe(1);
    expect(chapterIndexAt(300)).toBe(3);
    expect(chapterIndexAt(9999)).toBe(TRAINING_CHAPTERS.length - 1);
  });

  it("chapters are sorted and start at zero", () => {
    expect(TRAINING_CHAPTERS[0].start).toBe(0);
    for (let i = 1; i < TRAINING_CHAPTERS.length; i++) {
      expect(TRAINING_CHAPTERS[i].start).toBeGreaterThan(TRAINING_CHAPTERS[i - 1].start);
    }
  });
});
