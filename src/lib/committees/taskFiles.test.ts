import { describe, expect, it } from "vitest";
import {
  MAX_FILE_BYTES,
  attachmentPath,
  canContribute,
  canEditComment,
  canRemoveOwnOrChair,
  commentRecipients,
  fileError,
  formatBytes,
  mimeForFile,
  pathBelongsTo,
  storageSafeName,
} from "./taskFiles";

describe("file rules", () => {
  it("decides the type by extension", () => {
    expect(mimeForFile("Bütçe.XLSX")).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    expect(mimeForFile("liste.csv")).toBe("text/csv");
    expect(mimeForFile("script.exe")).toBeNull();
    expect(mimeForFile("noextension")).toBeNull();
    expect(mimeForFile(".pdf")).toBeNull();
  });

  it("checks name, type, size and count", () => {
    expect(fileError({ name: "teklif.pdf", size: 1000 })).toBeNull();
    expect(fileError({ name: "virus.exe", size: 10 })).toMatch(/türü/);
    expect(fileError({ name: "bos.pdf", size: 0 })).toMatch(/boş/);
    expect(fileError({ name: "buyuk.pdf", size: MAX_FILE_BYTES + 1 })).toMatch(/10 MB/);
    expect(fileError({ name: "tam.pdf", size: MAX_FILE_BYTES })).toBeNull();
    expect(fileError({ name: "x.pdf", size: 10 }, 20)).toMatch(/en fazla 20/);
  });

  it("makes storage-safe names and paths", () => {
    expect(storageSafeName("Saha Kiralama Teklifi (Şubat).PDF")).toBe("Saha-Kiralama-Teklifi-Subat.pdf");
    expect(storageSafeName("çğıöşü İĞ.docx")).toBe("cgiosu-IG.docx");
    expect(storageSafeName("../../etc/passwd")).toBe("passwd");
    expect(storageSafeName("C:\\Belgeler\\rapor.pdf")).toBe("rapor.pdf");
    expect(storageSafeName("???.png")).toBe("dosya.png");
    expect(attachmentPath("c1", "t1", "u1", "a b.pdf")).toBe("c1/t1/u1-a-b.pdf");
  });

  it("only accepts paths under the task's own folder", () => {
    expect(pathBelongsTo("c1/t1/u1-a.pdf", "c1", "t1")).toBe(true);
    expect(pathBelongsTo("c1/t2/u1-a.pdf", "c1", "t1")).toBe(false);
    expect(pathBelongsTo("c2/t1/u1-a.pdf", "c1", "t1")).toBe(false);
    expect(pathBelongsTo("c1/t1/x/../u1-a.pdf", "c1", "t1")).toBe(false);
    expect(pathBelongsTo("c1/t1/", "c1", "t1")).toBe(false);
  });

  it("formats sizes", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2 KB");
    expect(formatBytes(1.5 * 1024 * 1024)).toBe("1,5 MB");
  });
});

describe("comment rules", () => {
  it("members write, board only reads", () => {
    expect(canContribute({ isMember: true, isChair: false })).toBe(true);
    expect(canContribute({ isMember: false, isChair: true })).toBe(true);
    expect(canContribute({ isMember: false, isChair: false })).toBe(false);
  });

  it("authors edit; authors or the chair remove", () => {
    expect(canEditComment("u1", "u1")).toBe(true);
    expect(canEditComment("u1", "u2")).toBe(false);
    expect(canEditComment("u1", null)).toBe(false);
    expect(canRemoveOwnOrChair({ isChair: false, userId: "u1", ownerId: "u1" })).toBe(true);
    expect(canRemoveOwnOrChair({ isChair: false, userId: "u1", ownerId: "u2" })).toBe(false);
    expect(canRemoveOwnOrChair({ isChair: true, userId: "u1", ownerId: null })).toBe(true);
  });

  it("notifies assignees, chairs and earlier commenters once, never the author", () => {
    expect(
      commentRecipients({
        authorId: "a",
        assigneeIds: ["a", "b"],
        chairIds: ["c"],
        previousCommenterIds: ["b", "d", null, "a"],
      }),
    ).toEqual(["b", "c", "d"]);
  });
});
