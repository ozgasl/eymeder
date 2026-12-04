import { createHash } from "crypto";

// Takvim aboneliği token'ının veritabanında saklanan özeti (sunucu tarafı).
export const hashFeedToken = (token: string) => createHash("sha256").update(token).digest("hex");
