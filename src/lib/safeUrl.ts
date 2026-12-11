/**
 * Validates user- or database-supplied external URLs before placing them in
 * `<a href>` or `window.open()`. Accepts only `http:` and `https:` schemes so
 * `javascript:`, `data:`, or `vbscript:` payloads can never execute.
 */
export function safeHttpUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Reject ASCII control characters (including CR/LF/NUL/tab) that browsers may strip
  // before parsing a protocol scheme.
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}
