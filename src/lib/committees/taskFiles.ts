// Görev yorumları ve dosya ekleri (Faz 5b) için saf kurallar. Sınırlar
// 20261209100000_committee_task_comments_files.sql'deki bucket ve tablo
// kısıtlarıyla aynı olmalı.

export const COMMITTEE_FILES_BUCKET = "committee-files";
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_FILES_PER_TASK = 20;
export const MAX_COMMENT_LENGTH = 4000;

/** Uzantı → MIME. Tarayıcının bildirdiği tür güvenilmez (CSV'yi Excel sanar, boş gelir), uzantı esas alınır. */
export const FILE_TYPES: Readonly<Record<string, string>> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  txt: "text/plain",
  csv: "text/csv",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  odt: "application/vnd.oasis.opendocument.text",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  odp: "application/vnd.oasis.opendocument.presentation",
};

export const ACCEPT_ATTRIBUTE = Object.keys(FILE_TYPES)
  .map((ext) => `.${ext}`)
  .join(",");

/** Yol parçalarını atar: "../../a.pdf" → "a.pdf", "C:\\x\\a.pdf" → "a.pdf". */
export function baseName(name: string): string {
  return name.split(/[\\/]/).pop() ?? "";
}

export function fileExtension(name: string): string {
  const base = baseName(name);
  const dot = base.lastIndexOf(".");
  const ext = dot > 0 ? base.slice(dot + 1).toLowerCase() : "";
  return /^[a-z0-9]{1,8}$/.test(ext) ? ext : "";
}

export function mimeForFile(name: string): string | null {
  return FILE_TYPES[fileExtension(name)] ?? null;
}

/** Yüklenemiyorsa nedeni, yüklenebiliyorsa null. */
export function fileError(file: { name: string; size: number }, existingCount = 0): string | null {
  const name = file.name.trim();
  if (!name || name.length > 255) return "Dosya adı 1–255 karakter olmalı.";
  if (!mimeForFile(name)) return "Bu dosya türü yüklenemez. PDF, görsel, Office/LibreOffice belgesi, TXT veya CSV yükleyin.";
  if (file.size <= 0) return "Dosya boş.";
  if (file.size > MAX_FILE_BYTES) return "Dosya 10 MB'tan büyük olamaz.";
  if (existingCount >= MAX_FILES_PER_TASK) return `Bir göreve en fazla ${MAX_FILES_PER_TASK} dosya eklenebilir.`;
  return null;
}

const TR_ASCII: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", Ç: "C", Ğ: "G", İ: "I", Ö: "O", Ş: "S", Ü: "U" };

/** Depolama yolu için güvenli ad: ASCII, boşluksuz, en fazla 80 karakter, uzantı korunur. */
export function storageSafeName(name: string): string {
  const file = baseName(name);
  const ext = fileExtension(file);
  const base = (ext ? file.slice(0, -(ext.length + 1)) : file)
    .replace(/[çğıöşüÇĞİÖŞÜ]/g, (ch) => TR_ASCII[ch] ?? ch)
    .normalize("NFKD")
    .replace(/[^\w.-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 80);
  return `${base || "dosya"}${ext ? `.${ext}` : ""}`;
}

/** committee/task/benzersiz-önek-ad: yol, dosyanın hangi göreve ait olduğunu taşır. */
export function attachmentPath(committeeId: string, taskId: string, uniqueId: string, name: string): string {
  return `${committeeId}/${taskId}/${uniqueId}-${storageSafeName(name)}`;
}

/** İstemcinin geri gönderdiği yol gerçekten bu göreve verilmiş bir yol mu? */
export function pathBelongsTo(path: string, committeeId: string, taskId: string): boolean {
  const prefix = `${committeeId}/${taskId}/`;
  if (!path.startsWith(prefix)) return false;
  const rest = path.slice(prefix.length);
  return rest.length > 0 && !rest.includes("/") && !rest.includes("..");
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} MB`;
}

/** Yorum yazmak ve dosya eklemek: komitenin üyeleri (başkan dahil). YK/DK/admin salt okur (karar D). */
export function canContribute(p: { isMember: boolean; isChair: boolean; isAdmin?: boolean }): boolean {
  return p.isMember || p.isChair || !!p.isAdmin;
}

/** Yorumu yalnızca yazanı düzenler; yazanı ya da başkan siler. Dosya için de aynı. */
export function canEditComment(userId: string, authorId: string | null): boolean {
  return !!authorId && authorId === userId;
}

export function canRemoveOwnOrChair(p: { isChair: boolean; userId: string; ownerId: string | null }): boolean {
  return p.isChair || (!!p.ownerId && p.ownerId === p.userId);
}

/**
 * Yeni yorumda kime bildirim gider: görevin sorumluları, komite başkanı ve
 * daha önce yorum yazanlar; yazan hariç, her kişi bir kez.
 */
export function commentRecipients(input: {
  authorId: string;
  assigneeIds: readonly string[];
  chairIds: readonly string[];
  previousCommenterIds: readonly (string | null)[];
}): string[] {
  const ids = new Set<string>();
  for (const id of [...input.assigneeIds, ...input.chairIds, ...input.previousCommenterIds]) {
    if (id && id !== input.authorId) ids.add(id);
  }
  return [...ids];
}
